// shared/pos/sync.ts — catalog sync, receipt number blocks, and the outbox
// drain (Frontend-Build.md §6.1 and §6.5). Plain async functions so they can
// move into the Electron main process unchanged.
//
// Offline rules this file enforces:
//   • an outbox item is removed ONLY after the server acknowledged it;
//   • the same client_txn_id is always safe to resend (the server de-dupes);
//   • failures back off and never drop data.
"use client";

import { api, isApiError, type Meta } from "@/shared/api/client";
import { getMeta, getOfflineStore, setMeta } from "@/shared/offline/store";
import { uuidv7 } from "@/shared/lib/uuid";
import { pullRoster } from "./roster";
import { usePos, type SyncIssue } from "./store";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;

export type OutboxItem = {
	client_txn_id: string;
	kind: "sale";
	payload: Row;
	created_at: string;
	attempts: number;
	last_error?: string;
};

const pickRows = (data: unknown): Row[] => {
	if (Array.isArray(data)) return data;
	const d = data as Row | null;
	return d?.items ?? d?.changes ?? d?.rows ?? [];
};

/** Pulls /catalog/changes/:entity since the stored cursor, looping until done. */
async function pullEntity(entity: "products" | "variants" | "barcodes", table: "products" | "variants" | "barcodes", onProgress?: (n: number) => void) {
	const store = getOfflineStore();
	let since = (await getMeta<string>(`cursor:${entity}`)) ?? "0";
	let total = 0;
	for (let guard = 0; guard < 500; guard++) {
		const r = await api<Row | Row[]>(`/catalog/changes/${entity}`, { query: { since, limit: 500 }, noRedirect: true });
		const rows = pickRows(r.data);
		const next = (r.data as Row | null)?.next_cursor ?? (r.meta as (Meta & { next_cursor?: string }) | undefined)?.next_cursor;
		const key = table === "barcodes" ? "barcode" : "id";
		const deleted = rows.filter((x) => x.deleted || x.is_deleted);
		await store.putMany(table, rows.filter((x) => !x.deleted && !x.is_deleted));
		for (const d of deleted) await store.remove(table, String(d[key]));
		total += rows.length;
		onProgress?.(total);
		if (!next || next === since || rows.length === 0) break;
		since = String(next);
		await setMeta(`cursor:${entity}`, since);
	}
	await setMeta(`cursor:${entity}`, since);
	return total;
}

/** Which products this site may sell (assortments). Re-pulls from zero if the tenant's ranging mode changed. */
async function pullAvailability(locationId: string) {
	const store = getOfflineStore();
	const mode = await api<{ value?: boolean }>("/tenant/settings/catalog.ranged_by_default", { noRedirect: true }).then((r) => r.data?.value !== false).catch(() => undefined);
	const cached = await getMeta<boolean>("rangedByDefault");
	if (mode !== undefined && cached !== undefined && mode !== cached) {
		await store.clear("availability");
		await setMeta("cursor:availability", "0");
	}
	if (mode !== undefined) await setMeta("rangedByDefault", mode);
	let since = (await getMeta<string>("cursor:availability")) ?? "0";
	for (let guard = 0; guard < 500; guard++) {
		const r = await api<Row | Row[]>("/catalog/changes/availability", { query: { location_id: locationId, since, limit: 500 }, noRedirect: true });
		const rows = pickRows(r.data);
		await store.putMany("availability", rows.map((x) => ({ variant_id: x.variant_id, is_available: x.is_available !== false })));
		const next = (r.data as Row | null)?.next_cursor;
		if (!next || next === since || rows.length === 0) break;
		since = String(next);
		await setMeta("cursor:availability", since);
	}
	await setMeta("cursor:availability", since);
}

async function pullPrices() {
	const store = getOfflineStore();
	const lists = await api<Row[]>("/pricing/price-lists", { query: { limit: 200 }, noRedirect: true });
	const rows: Row[] = [];
	for (const l of pickRows(lists.data)) {
		for (let page = 1; page < 50; page++) {
			const r = await api<Row[]>(`/pricing/price-lists/${l.id}/items`, { query: { current: true, limit: 200, page }, noRedirect: true });
			rows.push(...pickRows(r.data));
			if (!r.meta?.has_more) break;
		}
	}
	// First list wins per variant (lists are returned default-first).
	const seen = new Set<string>();
	await store.clear("prices");
	await store.putMany(
		"prices",
		rows.filter((p) => (seen.has(String(p.variant_id)) ? false : (seen.add(String(p.variant_id)), true))).map((p) => ({ variant_id: p.variant_id, price: p.price, uom_id: p.uom_id })),
	);
}

export type SyncProgress = (step: string) => void;

/** Initial or incremental catalog + configuration sync. Safe to call repeatedly. */
export async function syncCatalog(locationId: string, progress?: SyncProgress) {
	const store = getOfflineStore();
	progress?.("Products");
	await pullEntity("products", "products", (n) => progress?.(`Products (${n})`));
	progress?.("Variants");
	await pullEntity("variants", "variants", (n) => progress?.(`Variants (${n})`));
	progress?.("Barcodes");
	await pullEntity("barcodes", "barcodes", (n) => progress?.(`Barcodes (${n})`));
	progress?.("Prices");
	await pullPrices();
	progress?.("Site availability");
	await pullAvailability(locationId);
	progress?.("Offline sign-in");
	await pullRoster().catch(() => undefined);
	progress?.("Tenders and discounts");
	const tenders = await api<Row[]>(`/sales/locations/${locationId}/tenders`, { noRedirect: true });
	await store.clear("tenders");
	await store.putMany("tenders", pickRows(tenders.data));
	const discounts = await api<Row[]>("/pricing/discount-types", { query: { limit: 100 }, noRedirect: true });
	await store.clear("discount_types");
	await store.putMany("discount_types", pickRows(discounts.data));
	const cats = await api<Row[]>("/catalog/categories", { query: { limit: 200 }, noRedirect: true }).catch(() => undefined);
	if (cats) await setMeta("categories", pickRows(cats.data));
	await setMeta("lastCatalogSync", new Date().toISOString());
}

/* ── Receipt number blocks ───────────────────────────────────────────── */

export type ReceiptBlock = { sequenceId: string; prefix: string; next: number; end: number; padding: number };

export async function reserveReceiptBlock(terminalId: string, size = 200): Promise<ReceiptBlock | undefined> {
	const seqs = await api<Row[]>("/org/document-sequences", { query: { limit: 100 }, noRedirect: true });
	const seq = pickRows(seqs.data).find((s) => /sale|receipt|invoice/i.test(String(s.doc_type ?? s.code ?? "")));
	if (!seq) return undefined;
	const r = await api<Row>(`/org/document-sequences/${seq.id}/blocks`, { method: "POST", body: { terminal_id: terminalId, size }, idempotencyKey: uuidv7(), noRedirect: true });
	const b = r.data;
	const block: ReceiptBlock = { sequenceId: String(seq.id), prefix: String(b.prefix ?? seq.prefix ?? ""), next: Number(b.start ?? b.range_start ?? b.next ?? 1), end: Number(b.end ?? b.range_end), padding: Number(seq.padding ?? 8) };
	await setMeta("receiptBlock", block);
	return block;
}

/** Next offline receipt number, refilling when under ~20% remain. Returns undefined if no block exists. */
export async function nextReceiptNumber(terminalId: string, online: boolean): Promise<string | undefined> {
	let block = await getMeta<ReceiptBlock>("receiptBlock");
	if (online && (!block || (block.end - block.next) / Math.max(1, block.end - block.next + 1) < 0.2 || block.next > block.end)) {
		block = (await reserveReceiptBlock(terminalId).catch(() => undefined)) ?? block;
	}
	if (!block || block.next > block.end) return undefined;
	const no = `${block.prefix}${String(block.next).padStart(block.padding, "0")}`;
	await setMeta("receiptBlock", { ...block, next: block.next + 1 });
	return no;
}

/* ── Outbox ──────────────────────────────────────────────────────────── */

export async function enqueueSale(payload: Row) {
	const item: OutboxItem = { client_txn_id: String(payload.client_txn_id), kind: "sale", payload, created_at: new Date().toISOString(), attempts: 0 };
	await getOfflineStore().putMany("outbox", [item as unknown as Row]);
}

export async function outboxItems(): Promise<OutboxItem[]> {
	return (await getOfflineStore().getAll<OutboxItem>("outbox")).sort((a, b) => a.created_at.localeCompare(b.created_at));
}

const BACKOFF = [1000, 2000, 5000, 30_000, 60_000];
export const backoffMs = (attempts: number) => BACKOFF[Math.min(attempts, BACKOFF.length - 1)];

export type DrainResult = { sent: number; failed: number; remaining: number; stopped?: "network" | "auth" };

/** Sends up to 1000 queued sales per batch, in order. Never removes an item the server hasn't acknowledged. */
export async function drainOutbox(): Promise<DrainResult> {
	const store = getOfflineStore();
	let sent = 0;
	let failed = 0;
	for (let batchNo = 0; batchNo < 50; batchNo++) {
		const items = (await outboxItems()).slice(0, 1000);
		if (!items.length) break;
		let res: Row;
		try {
			// The device key authenticates the upload: the cashier's token may have expired while offline.
			// The terminal decides the site; each sale carries cashier_membership_id.
			res = (await api<Row>("/devices/sync", { method: "POST", body: { batch_id: uuidv7(), sales: items.map((i) => i.payload) }, noRedirect: true })).data;
		} catch (e) {
			if (isApiError(e) && (e.status === 0 || e.status >= 500)) return { sent, failed, remaining: items.length, stopped: "network" };
			if (isApiError(e) && e.code === "UNAUTHENTICATED") return { sent, failed, remaining: items.length, stopped: "auth" };
			// 422 names the failing sales[i] (e.g. a missing cashier): flag those, keep every item.
			if (isApiError(e) && e.status === 422) {
				const bad = new Set(e.fields.map((f) => /sales\[(\d+)\]/.exec(f.field)?.[1]).filter(Boolean).map(Number));
				usePos.getState().addIssues(items.filter((_, i) => bad.has(i)).map((i) => ({ id: uuidv7(), clientTxnId: i.client_txn_id, docNo: i.payload.doc_no, kind: "rejected", message: e.message, at: new Date().toISOString() })));
			}
			// Whole batch rejected (e.g. validation): record on every item, keep them.
			const msg = e instanceof Error ? e.message : "Sync failed";
			await store.putMany("outbox", items.map((i) => ({ ...i, attempts: i.attempts + 1, last_error: msg })) as unknown as Row[]);
			return { sent, failed: failed + items.length, remaining: items.length };
		}
		const results: Row[] = res.results ?? res.sales ?? [];
		const issues: SyncIssue[] = [];
		const byId = new Map(results.map((r) => [String(r.client_txn_id), r]));
		let progressed = 0;
		for (const item of items) {
			const r = byId.get(item.client_txn_id);
			const ok = r && (r.sale_id || r.duplicate || r.status === "ok" || r.status === "created");
			if (ok) {
				await store.remove("outbox", item.client_txn_id);
				progressed++;
				sent++;
				for (const w of (r.warnings as (string | Row)[] | undefined) ?? [])
					issues.push({ id: uuidv7(), clientTxnId: item.client_txn_id, docNo: item.payload.doc_no, kind: typeof w === "string" ? w : String(w.code ?? "warning"), message: typeof w === "string" ? w : String(w.message ?? w.code), at: new Date().toISOString() });
			} else {
				failed++;
				await store.putMany("outbox", [{ ...item, attempts: item.attempts + 1, last_error: String(r?.error ?? r?.message ?? "Not acknowledged") }] as unknown as Row[]);
			}
		}
		if (issues.length) usePos.getState().addIssues(issues);
		if (progressed === 0) break;
	}
	return { sent, failed, remaining: (await outboxItems()).length };
}

"use client";

import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CalendarClock, Flame, Trash2, X } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { api, describeError } from "@/shared/api/client";
import { invalidateApi, useApiGet, useApiList } from "@/shared/api/hooks";
import { useSession } from "@/shared/auth/session";
import { formatMoney, mul, add } from "@/shared/lib/money";
import { todayISO } from "@/shared/lib/format";
import { uuidv7 } from "@/shared/lib/uuid";
import { requestOverride } from "@/shared/pos/override";
import type { Device, Shift } from "@/shared/pos/store";
import type { CatalogItem, Category } from "@/shared/pos/useCatalog";
import type { Row } from "@/shared/screens/types";
import { Button, IconButton } from "@/shared/ui/Button";
import { Callout } from "@/shared/ui/Callout";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { Dialog } from "@/shared/ui/Dialog";
import { EmptyState } from "@/shared/ui/EmptyState";
import { Field } from "@/shared/ui/Field";
import { Input } from "@/shared/ui/Input";
import { NumericKeypad, ProductTile, TableTile } from "@/shared/ui/pos";
import { SearchInput } from "@/shared/ui/SearchInput";
import { Tabs } from "@/shared/ui/Tabs";
import { useAppToast } from "@/shared/ui/ToastContainer";
import { PaymentSheet } from "./PaymentSheet";

type Catalog = { items: CatalogItem[]; categories: Category[] };

const minutesSince = (iso?: string) => (iso ? Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000)) : 0);
const elapsed = (iso?: string) => (iso ? `${minutesSince(iso)} min` : undefined);

/** Server view (Frontend-Build.md §7.1): the floor, open a tab on a table, order by course, fire, pay. */
export function FloorMode({ device, shift, catalog, onBack }: { device: Device; shift: Shift; catalog: Catalog; onBack: () => void }) {
	const toast = useAppToast();
	const qc = useQueryClient();
	const [area, setArea] = useState("");
	const [tab, setTab] = useState<{ table: Row; orderId: string }>();
	const [starting, setStarting] = useState<Row>();
	const [covers, setCovers] = useState("2");
	const [resOpen, setResOpen] = useState(false);
	const [busy, setBusy] = useState(false);
	const key = useRef(uuidv7());

	const tables = useApiList("/fnb/tables", { location_id: device.locationId, limit: 200 }, { refetchInterval: 10_000 });
	const areas = useApiList("/fnb/areas", { location_id: device.locationId, limit: 50 });
	const areaList: Row[] = areas.data?.items ?? [];
	const activeArea = area || String(areaList[0]?.id ?? "");
	const shown: Row[] = (tables.data?.items ?? []).filter((t) => !activeArea || String(t.area_id) === activeArea);

	async function openTab() {
		if (!starting) return;
		setBusy(true);
		try {
			const r = await api<Row>("/fnb/orders", { method: "POST", body: { table_id: starting.id, covers: Number(covers) || 1, terminal_id: device.terminalId }, idempotencyKey: key.current });
			key.current = uuidv7();
			await invalidateApi(qc, "/fnb/tables");
			setTab({ table: starting, orderId: String(r.data.id) });
			setStarting(undefined);
		} catch (e) {
			toast.error(describeError(e));
		} finally {
			setBusy(false);
		}
	}

	if (tab) return <TabScreen device={device} shift={shift} catalog={catalog} table={tab.table} orderId={tab.orderId} onClose={() => setTab(undefined)} />;

	return (
		<div className="flex h-dvh flex-col bg-canvas">
			<header className="flex items-center gap-3 border-b border-text-200 bg-surface px-4 py-3">
				<IconButton size="lg" variant="neutral" icon={<ArrowLeft />} aria-label="Back to retail" onClick={onBack} />
				<h1 className="text-xl font-semibold">Tables</h1>
				<Button size="lg" variant="secondary" className="ml-auto" leftIcon={<CalendarClock />} onClick={() => setResOpen(true)}>
					Reservations
				</Button>
			</header>
			<div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
				{areaList.length > 0 && <Tabs variant="track" aria-label="Dining area" value={activeArea} onValueChange={setArea} items={areaList.map((a) => ({ value: String(a.id), label: String(a.name) }))} />}
				{tables.isLoading ? (
					<p className="p-8 text-center text-text-500">Loading tables…</p>
				) : shown.length === 0 ? (
					<EmptyState title="No tables here" description="Add tables in Back Office → F&B → Tables." />
				) : (
					<div className="overflow-auto rounded-xl border border-dashed border-text-200 bg-surface">
						<div className="relative" style={{ width: Math.max(640, ...shown.map((t) => Number(t.pos_x ?? 0) + 140)), height: Math.max(380, ...shown.map((t) => Number(t.pos_y ?? 0) + 140)) }}>
							{shown.map((t) => (
								<TableTile key={String(t.id)} code={String(t.code)} status={String(t.status ?? "available")} seats={t.seats} covers={t.covers} elapsed={elapsed(t.opened_at)} style={{ position: "absolute", left: Number(t.pos_x ?? 0), top: Number(t.pos_y ?? 0) }}
									onClick={() => (t.open_order_id ? setTab({ table: t, orderId: String(t.open_order_id) }) : t.status === "blocked" ? toast.warning("This table is blocked.") : (setCovers(String(t.seats ? Math.min(Number(t.seats), 2) : 2)), setStarting(t)))} />
							))}
						</div>
					</div>
				)}
			</div>

			<Dialog open={!!starting} onClose={() => setStarting(undefined)} size="sm" title={`Table ${starting?.code ?? ""}`} description="How many guests?" footer={<Button size="xl" loading={busy} onClick={openTab}>Open tab</Button>}>
				<div className="space-y-3">
					<p className="text-center text-5xl font-bold tabular-nums">{covers || "0"}</p>
					<NumericKeypad value={covers} onChange={setCovers} maxLength={3} />
				</div>
			</Dialog>
			{resOpen && <ReservationsDialog device={device} onClose={() => setResOpen(false)} onSeated={(orderId, tableId) => { setResOpen(false); const t = (tables.data?.items ?? []).find((x) => String(x.id) === tableId); if (orderId && t) setTab({ table: t, orderId }); void invalidateApi(qc, "/fnb/tables"); }} />}
		</div>
	);
}

function ReservationsDialog({ device, onClose, onSeated }: { device: Device; onClose: () => void; onSeated: (orderId: string | undefined, tableId: string) => void }) {
	const toast = useAppToast();
	const list = useApiList("/fnb/reservations", { location_id: device.locationId, date: todayISO(), limit: 50 });
	return (
		<Dialog open onClose={onClose} size="md" title="Reservations today" description="Seat a party to open a tab on their table.">
			<ul className="space-y-2">
				{(list.data?.items ?? []).length === 0 && <li className="p-6 text-center text-sm text-text-500">No reservations today.</li>}
				{(list.data?.items ?? []).map((r) => (
					<li key={String(r.id)} className="flex items-center justify-between gap-3 rounded-lg border border-text-200 p-3">
						<div>
							<p className="font-medium">{r.guest_name ?? r.name} · party of {r.party_size}</p>
							<p className="text-xs text-text-500">{new Date(r.reserved_at ?? r.starts_at).toLocaleTimeString("en-PH", { hour: "2-digit", minute: "2-digit" })} · {r.status}</p>
						</div>
						{["booked", "confirmed", "pending"].includes(String(r.status)) && (
							<Button size="lg" onClick={async () => { try { const s = await api<Row>(`/fnb/reservations/${r.id}/seat`, { method: "POST", idempotencyKey: uuidv7() }); onSeated(s.data.id ?? s.data.order_id, String(r.table_id ?? s.data.table_id)); } catch (e) { toast.error(describeError(e)); } }}>Seat</Button>
						)}
					</li>
				))}
			</ul>
		</Dialog>
	);
}

/* ── One table's tab ─────────────────────────────────────────────────── */

type ModGroup = { id?: string; name: string; required?: boolean; max?: number; options: { id?: string; name: string; price?: string }[] };

function TabScreen({ device, shift, catalog, table, orderId, onClose }: { device: Device; shift: Shift; catalog: Catalog; table: Row; orderId: string; onClose: () => void }) {
	const toast = useAppToast();
	const qc = useQueryClient();
	const { can } = useSession();
	const order = useApiGet<Row>(`/fnb/orders/${orderId}`, undefined, { refetchInterval: 8000 });
	const [query, setQuery] = useState("");
	const [category, setCategory] = useState("all");
	const [course, setCourse] = useState("1");
	const [mods, setMods] = useState<{ item: CatalogItem; groups: ModGroup[] }>();
	const [paying, setPaying] = useState(false);
	const [cancelling, setCancelling] = useState(false);
	const [busy, setBusy] = useState(false);
	const modCache = useRef(new Map<string, ModGroup[]>());

	const o = order.data;
	const items: Row[] = useMemo(() => o?.items ?? o?.lines ?? [], [o]);
	const byCourse = useMemo(() => {
		const m = new Map<string, Row[]>();
		for (const i of items) m.set(String(i.course ?? "1"), [...(m.get(String(i.course ?? "1")) ?? []), i]);
		return [...m.entries()].sort(([a], [b]) => a.localeCompare(b));
	}, [items]);
	const total = String(o?.total ?? add(...items.map((i) => i.line_total ?? mul(i.qty, i.unit_price ?? 0))).toFixed(2));
	const pending = items.filter((i) => (i.fire_status ?? i.status) === "pending").length;
	const shown = catalog.items.filter((i) => (category === "all" || i.categoryId === category) && (!query || i.name.toLowerCase().includes(query.toLowerCase()))).slice(0, 60);

	const refresh = () => Promise.all([order.refetch(), invalidateApi(qc, "/fnb/tables")]);
	async function call(fn: () => Promise<unknown>, ok?: string) {
		setBusy(true);
		try {
			await fn();
			if (ok) toast.success(ok);
			await refresh();
		} catch (e) {
			toast.error(describeError(e));
		} finally {
			setBusy(false);
		}
	}

	async function addItem(item: CatalogItem) {
		if (!item.price) return toast.error(`${item.name} has no price.`);
		let groups = modCache.current.get(item.productId);
		if (!groups) {
			// Modifier groups come with the product (e.g. Pearls on Milk tea).
			const p = await api<Row>(`/catalog/products/${item.productId}`, { noRedirect: true }).then((r) => r.data).catch(() => undefined);
			groups = ((p?.modifier_groups ?? p?.modifiers ?? []) as ModGroup[]).filter((g) => g.options?.length);
			modCache.current.set(item.productId, groups);
		}
		if (groups.length) return setMods({ item, groups });
		await send(item, []);
	}
	const send = (item: CatalogItem, modifiers: { id?: string; name: string }[], notes?: string) =>
		call(() => api(`/fnb/orders/${orderId}/items`, { method: "POST", idempotencyKey: uuidv7(), body: { items: [{ variant_id: item.variantId, qty: "1", modifiers, course, ...(notes && { notes }) }] } }));

	async function voidItem(i: Row) {
		// Voiding a sent item needs a supervisor when the server won't allow the cashier to.
		let token: string | undefined;
		if (!can("sales.void")) {
			const ov = await requestOverride("sales.void", `A supervisor must approve voiding ${i.name}.`);
			if (!ov) return;
			token = ov.token;
		}
		const reason = window.prompt("Reason for voiding this item?")?.trim();
		if (!reason) return;
		await call(() => api(`/fnb/items/${i.id}/void`, { method: "POST", body: { reason }, idempotencyKey: uuidv7(), overrideToken: token }), "Item voided.");
	}

	return (
		<div className="flex h-dvh flex-col bg-canvas">
			<header className="flex items-center gap-3 border-b border-text-200 bg-surface px-4 py-3">
				<IconButton size="lg" variant="neutral" icon={<ArrowLeft />} aria-label="Back to tables" onClick={onClose} />
				<h1 className="text-xl font-semibold">Table {String(table.code)}</h1>
				<span className="text-sm text-text-500">{o?.covers ?? table.covers ?? "–"} covers</span>
			</header>
			<div className="grid min-h-0 flex-1 lg:grid-cols-[1fr_26rem]">
				<section aria-label="Menu" className="flex min-h-0 flex-col gap-3 p-4">
					<SearchInput className="h-12 w-full" placeholder="Search the menu" aria-label="Search the menu" value={query} onValueChange={setQuery} />
					{catalog.categories.length > 0 && <div className="overflow-x-auto"><Tabs variant="track" aria-label="Categories" value={category} onValueChange={setCategory} items={[{ value: "all", label: "All" }, ...catalog.categories.filter((c) => catalog.items.some((i) => i.categoryId === c.id)).map((c) => ({ value: c.id, label: c.name }))]} /></div>}
					<div className="min-h-0 flex-1 overflow-y-auto">
						<ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
							{shown.map((i) => <li key={i.variantId}><ProductTile name={i.name} price={i.price} onClick={() => void addItem(i)} /></li>)}
						</ul>
					</div>
				</section>

				<aside aria-label="Tab" className="flex min-h-0 flex-col border-l border-text-200 bg-surface">
					<div className="flex items-center gap-2 border-b border-text-100 p-3">
						<span className="text-sm text-text-500">Add to course</span>
						{["1", "2", "3"].map((c) => <Button key={c} size="sm" variant={course === c ? "primary" : "neutral"} onClick={() => setCourse(c)}>{c}</Button>)}
					</div>
					<div className="min-h-0 flex-1 overflow-y-auto">
						{items.length === 0 && <p className="p-8 text-center text-sm text-text-500">Tap an item to add it to this tab.</p>}
						{byCourse.map(([c, list]) => (
							<section key={c} aria-label={`Course ${c}`}>
								<h2 className="bg-text-50 px-4 py-1.5 text-xs font-semibold uppercase tracking-wide text-text-500">Course {c}</h2>
								<ul className="divide-y divide-text-100">
									{list.map((i) => {
										const st = String(i.fire_status ?? i.status ?? "pending");
										return (
											<li key={String(i.id)} className="flex items-start gap-2 px-4 py-2.5">
												<div className="min-w-0 flex-1">
													<p className="text-sm font-medium">{String(i.qty).replace(/\.0+$/, "")}× {i.name}</p>
													{(i.modifiers as (string | Row)[] | undefined)?.map((m, k) => <p key={k} className="pl-4 text-xs text-text-500">+ {typeof m === "string" ? m : m.name}</p>)}
													{i.notes && <p className="pl-4 text-xs italic text-text-500">“{i.notes}”</p>}
													<span className={`mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${st === "pending" ? "bg-amber-50 text-amber-800" : st === "ready" ? "bg-green-50 text-green-800" : "bg-blue-50 text-blue-800"}`}>{st === "pending" ? "Not sent" : st === "fired" ? "In kitchen" : st}</span>
												</div>
												<span className="text-sm font-semibold tabular-nums">{formatMoney(i.line_total ?? mul(i.qty, i.unit_price ?? 0))}</span>
												{st !== "voided" && <IconButton size="lg" variant="ghost" tone="destructive" icon={<Trash2 />} aria-label={`Void ${i.name}`} onClick={() => void voidItem(i)} />}
											</li>
										);
									})}
								</ul>
							</section>
						))}
					</div>
					<div className="space-y-2 border-t border-text-200 p-4">
						<div className="flex items-baseline justify-between"><span className="text-lg font-semibold">TOTAL</span><span className="text-4xl font-bold tabular-nums">{formatMoney(total)}</span></div>
						<div className="grid grid-cols-2 gap-2">
							<Button size="lg" variant="secondary" leftIcon={<Flame />} disabled={busy || pending === 0} onClick={() => call(() => api(`/fnb/orders/${orderId}/fire`, { method: "POST", body: { course }, idempotencyKey: uuidv7() }), "Sent to the kitchen.")}>Fire course {course}</Button>
							<Button size="lg" variant="secondary" leftIcon={<Flame />} disabled={busy || pending === 0} onClick={() => call(() => api(`/fnb/orders/${orderId}/fire`, { method: "POST", body: {}, idempotencyKey: uuidv7() }), "Everything sent.")}>Fire all</Button>
						</div>
						<div className="grid grid-cols-[1fr_2fr] gap-2">
							<Button size="xl" variant="secondary" tone="destructive" leftIcon={<X />} disabled={busy} onClick={() => setCancelling(true)} aria-label="Cancel tab">Cancel</Button>
							<Button size="xl" disabled={busy || items.length === 0} onClick={() => setPaying(true)}>PAY</Button>
						</div>
					</div>
				</aside>
			</div>

			{paying && <PaymentSheet device={device} shift={shift} total={total} tab={{ orderId, lines: items.map((i) => ({ name: String(i.name), qty: String(i.qty), unitPrice: String(i.unit_price ?? 0) })) }} onClose={() => setPaying(false)} onPaid={async () => { setPaying(false); await api(`/fnb/tables/${table.id}/status`, { method: "PATCH", body: { status: "dirty" }, noRedirect: true }).catch(() => undefined); await invalidateApi(qc, "/fnb/tables"); onClose(); }} />}
			<ConfirmDialog open={cancelling} onCancel={() => setCancelling(false)} tone="danger" title="Cancel this tab?" description="Items already sent to the kitchen are not recalled." notice="The table is released and nothing is charged." confirmLabel="Cancel tab" onConfirm={async () => { await api(`/fnb/orders/${orderId}/cancel`, { method: "POST", idempotencyKey: uuidv7() }).catch((e) => { toast.error(describeError(e)); throw e; }); setCancelling(false); await invalidateApi(qc, "/fnb/tables"); onClose(); }} />
			{mods && <ModifierSheet item={mods.item} groups={mods.groups} onClose={() => setMods(undefined)} onAdd={(m, notes) => { const it = mods.item; setMods(undefined); void send(it, m, notes); }} />}
		</div>
	);
}

function ModifierSheet({ item, groups, onClose, onAdd }: { item: CatalogItem; groups: ModGroup[]; onClose: () => void; onAdd: (mods: { id?: string; name: string }[], notes?: string) => void }) {
	const [picked, setPicked] = useState<Record<string, string[]>>({});
	const [notes, setNotes] = useState("");
	const [error, setError] = useState<string>();
	const gk = (g: ModGroup, i: number) => g.id ?? String(i);
	const toggle = (g: ModGroup, i: number, name: string) => setPicked((p) => {
		const cur = p[gk(g, i)] ?? [];
		const max = g.max ?? (g.required ? 1 : 99);
		const next = cur.includes(name) ? cur.filter((x) => x !== name) : max === 1 ? [name] : [...cur, name].slice(-max);
		return { ...p, [gk(g, i)]: next };
	});
	function add() {
		const missing = groups.find((g, i) => g.required && !(picked[gk(g, i)]?.length));
		if (missing) return setError(`Choose an option for ${missing.name}.`);
		onAdd(groups.flatMap((g, i) => (picked[gk(g, i)] ?? []).map((n) => g.options.find((o) => o.name === n)!)).map((o) => ({ id: o.id, name: o.name })), notes.trim() || undefined);
	}
	return (
		<Dialog open onClose={onClose} size="md" title={item.name} description="Choose options" footer={<Button size="xl" onClick={add}>Add to tab</Button>}>
			<div className="space-y-5">
				{error && <Callout tone="danger">{error}</Callout>}
				{groups.map((g, i) => (
					<fieldset key={gk(g, i)}>
						<legend className="mb-2 text-sm font-semibold">{g.name}{g.required && <span className="text-danger"> *</span>}</legend>
						<div className="flex flex-wrap gap-2">
							{g.options.map((o) => <Button key={o.name} size="lg" variant={picked[gk(g, i)]?.includes(o.name) ? "primary" : "neutral"} aria-pressed={picked[gk(g, i)]?.includes(o.name)} onClick={() => toggle(g, i, o.name)}>{o.name}{o.price && Number(o.price) > 0 ? ` +${formatMoney(o.price)}` : ""}</Button>)}
						</div>
					</fieldset>
				))}
				<Field label="Note for the kitchen"><Input className="h-12" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. no ice" /></Field>
			</div>
		</Dialog>
	);
}


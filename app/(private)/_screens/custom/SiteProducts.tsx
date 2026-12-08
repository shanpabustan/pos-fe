"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Ban, Check, CircleSlash, Undo2 } from "lucide-react";
import { useMemo, useState } from "react";
import { api, describeError } from "@/shared/api/client";
import { invalidateApi, useApiGet, useApiList } from "@/shared/api/hooks";
import { useScope } from "@/shared/auth/scope";
import { AccessGuard, Gate } from "@/shared/auth/session";
import { uuidv7 } from "@/shared/lib/uuid";
import type { Row } from "@/shared/screens/types";
import { Button } from "@/shared/ui/Button";
import { Callout } from "@/shared/ui/Callout";
import { Checkbox } from "@/shared/ui/Checkbox";
import { EmptyState } from "@/shared/ui/EmptyState";
import { Field } from "@/shared/ui/Field";
import { SearchInput } from "@/shared/ui/SearchInput";
import { Select } from "@/shared/ui/Select";
import { SimplePager } from "@/shared/ui/SimplePager";
import { Table, type TableColumn } from "@/shared/ui/Table";
import { useAppToast } from "@/shared/ui/ToastContainer";
import { renderValue } from "@/shared/screens/cells";

type Patch = { is_ranged?: boolean | null; is_sellable?: boolean | null };

/** Which products each site carries and may sell (Frontend-Build.md §5.2, "Site products"). */
export function SiteProducts() {
	const toast = useAppToast();
	const qc = useQueryClient();
	const scope = useScope((s) => s.locationId);
	const locations = useApiList("/org/locations", { limit: 200 });
	const [choice, setChoice] = useState("");
	const [q, setQ] = useState("");
	const [availableOnly, setAvailableOnly] = useState(false);
	const [overridesOnly, setOverridesOnly] = useState(false);
	const [page, setPage] = useState(1);
	const [picked, setPicked] = useState<Set<string>>(new Set());
	const [busy, setBusy] = useState(false);

	const locs = locations.data?.items ?? [];
	const location = choice || scope || (locs.length === 1 ? String(locs[0].id) : "");
	const mode = useApiGet<{ value?: boolean }>("/tenant/settings/catalog.ranged_by_default");
	const rangedByDefault = mode.data?.value !== false;

	const path = `/catalog/locations/${location}/products`;
	const list = useApiList(path, { q, available_only: availableOnly || undefined, overrides_only: overridesOnly || undefined, page, limit: 50 }, { enabled: !!location });
	const rows: Row[] = useMemo(() => list.data?.items ?? [], [list.data]);
	const allPicked = rows.length > 0 && rows.every((r) => picked.has(String(r.variant_id)));

	async function apply(patch: Patch, success: string) {
		const chosen = rows.filter((r) => picked.has(String(r.variant_id)));
		if (!chosen.length) return;
		setBusy(true);
		try {
			// Each item is the site's full override: keep every field the row already overrides,
			// change only what was asked for, and send null to inherit.
			const items = chosen.map((r) => ({
				variant_id: r.variant_id,
				is_ranged: "is_ranged" in patch ? patch.is_ranged : (r.site_is_ranged ?? null),
				is_sellable: "is_sellable" in patch ? patch.is_sellable : (r.site_is_sellable ?? null),
				is_purchasable: r.site_is_purchasable ?? null,
				display_name: r.site_display_name ?? null,
				sort_order: r.site_sort_order ?? null,
			}));
			for (let i = 0; i < items.length; i += 500) {
				await api("/catalog/assortments", { method: "PUT", body: { location_id: location, items: items.slice(i, i + 500) }, idempotencyKey: uuidv7() });
			}
			await invalidateApi(qc, path);
			setPicked(new Set());
			toast.success(success);
		} catch (e) {
			toast.error(describeError(e)); // e.g. 403 POLICY_VIOLATION when an org policy locks overrides here
		} finally {
			setBusy(false);
		}
	}

	const flag = (effective: unknown, own: unknown, label: [string, string]) => (
		<span className={own !== null && own !== undefined ? "font-semibold text-text-900" : "text-text-600"}>
			{effective ? label[0] : label[1]}
			{(own === null || own === undefined) && <span className="ml-1 text-xs text-text-400">inherited</span>}
		</span>
	);

	const cols: TableColumn<Row>[] = [
		{ key: "sel", header: <Checkbox size="sm" aria-label="Select all on this page" checked={allPicked} onCheckedChange={(c) => setPicked(c ? new Set(rows.map((r) => String(r.variant_id))) : new Set())} />, cell: (r) => <Checkbox size="sm" aria-label={`Select ${r.name}`} checked={picked.has(String(r.variant_id))} onCheckedChange={(c) => setPicked((s) => { const n = new Set(s); if (c) n.add(String(r.variant_id)); else n.delete(String(r.variant_id)); return n; })} />, className: "w-10" },
		{ key: "sku", header: "SKU", cell: (r) => renderValue("mono", r.sku) },
		{ key: "name", header: "Item", cell: (r) => r.name ?? r.product_name },
		{ key: "ranged", header: "Carried here", cell: (r) => flag(r.is_ranged, r.site_is_ranged, ["Carried", "Not carried"]) },
		{ key: "sellable", header: "Sellable", cell: (r) => flag(r.is_sellable, r.site_is_sellable, ["Selling", "Stopped"]) },
		{ key: "avail", header: "POS may ring up", cell: (r) => (r.is_available ? <span className="inline-flex items-center gap-1 text-green-700"><Check className="size-4" /> Yes</span> : <span className="inline-flex items-center gap-1 text-text-500"><CircleSlash className="size-4" /> No</span>) },
	];

	return (
		<AccessGuard perm="catalog.view">
			<div className="space-y-5">
				<div className="space-y-1">
					<h2 className="text-2xl font-semibold tracking-tight text-text-900">Site products</h2>
					<p className="max-w-2xl text-sm text-text-500">Which products each site carries and may sell. The nearest setting wins: a store, then its region, then HQ.</p>
				</div>
				<Callout tone={rangedByDefault ? "info" : "warning"}>
					{rangedByDefault ? <><strong>Open assortment.</strong> Every product is carried everywhere unless it is de-ranged.</> : <><strong>Closed assortment.</strong> A site sells only what is ranged on it or on a parent (region, brand, HQ).</>} Change this in Settings.
				</Callout>
				<div className="flex flex-wrap items-end gap-3">
					<div className="w-64"><Field label="Location"><Select value={location} onChange={(e) => { setChoice(e.target.value); setPage(1); setPicked(new Set()); }} placeholder="Choose a location" options={locs.map((l) => ({ value: String(l.id), label: String(l.name) }))} /></Field></div>
					<SearchInput className="h-9 w-full sm:w-64" placeholder="Search products" aria-label="Search products" value={q} onValueChange={(v) => { setQ(v); setPage(1); }} />
					<Checkbox label="Available only" checked={availableOnly} onCheckedChange={(c) => { setAvailableOnly(c); setPage(1); }} />
					<Checkbox label="Overrides only" checked={overridesOnly} onCheckedChange={(c) => { setOverridesOnly(c); setPage(1); }} />
				</div>
				{!location ? <EmptyState title="Choose a location" description="Pick a site to see what it carries." /> : (
					<section className="space-y-3 rounded-xl border border-text-200 bg-surface p-4">
						<Gate perm="catalog.manage">
							<div className="flex flex-wrap items-center gap-2 rounded-lg bg-brand-subtle p-2" role="toolbar" aria-label="Bulk actions">
								<span className="px-2 text-sm font-medium text-text-700">{picked.size} selected</span>
								<Button size="sm" variant="secondary" leftIcon={<Check />} disabled={!picked.size || busy} onClick={() => apply({ is_ranged: true }, "Carried here.")}>Carry here</Button>
								<Button size="sm" variant="secondary" leftIcon={<Ban />} disabled={!picked.size || busy} onClick={() => apply({ is_ranged: false }, "No longer carried.")}>Do not carry</Button>
								<Button size="sm" variant="secondary" leftIcon={<CircleSlash />} disabled={!picked.size || busy} onClick={() => apply({ is_sellable: false }, "Selling stopped.")}>Stop selling</Button>
								<Button size="sm" variant="neutral" leftIcon={<Undo2 />} disabled={!picked.size || busy} onClick={() => apply({ is_ranged: null, is_sellable: null }, "Inheriting again.")}>Inherit</Button>
							</div>
						</Gate>
						{list.isError ? <Callout tone="danger">{describeError(list.error)}</Callout> : <Table caption="Site products" columns={cols} rows={rows} loading={list.isLoading} getRowKey={(r, i) => String(r.variant_id ?? i)} empty={<p className="text-sm text-text-500">No products match.</p>} />}
						<SimplePager page={page} hasMore={list.data?.meta?.has_more ?? false} count={rows.length} loading={list.isFetching} onPageChange={setPage} />
					</section>
				)}
			</div>
		</AccessGuard>
	);
}

// app/(private)/_screens/details.tsx — extra panels shown inside a record's
// detail drawer: product variants, price list items, count entry grid, role
// permission matrix, user role assignments, webhook deliveries, audit diff.
"use client";

import { Plus, Trash2 } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { api, describeError } from "@/shared/api/client";
import { invalidateApi, useApiGet, useApiList, useApiMutation } from "@/shared/api/hooks";
import { PERMISSION_AREAS } from "@/shared/auth/permissions";
import { Gate } from "@/shared/auth/session";
import { formatDateTime } from "@/shared/lib/format";
import { dec, toQty } from "@/shared/lib/money";
import { FormField } from "@/shared/screens/form";
import { renderValue } from "@/shared/screens/cells";
import type { Row } from "@/shared/screens/types";
import { Button, IconButton } from "@/shared/ui/Button";
import { Checkbox } from "@/shared/ui/Checkbox";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { Field } from "@/shared/ui/Field";
import { Input } from "@/shared/ui/Input";
import { JsonDiff } from "@/shared/ui/JsonDiff";
import { Table, type TableColumn } from "@/shared/ui/Table";
import { useAppToast } from "@/shared/ui/ToastContainer";
import { useQueryClient } from "@tanstack/react-query";

function Panel({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
	return (
		<section className="space-y-3 rounded-xl border border-text-200 p-4">
			<div className="flex items-center justify-between gap-2">
				<h3 className="text-sm font-semibold text-text-900">{title}</h3>
				{action}
			</div>
			{children}
		</section>
	);
}

/* ── Product variants ─────────────────────────────────────────────────── */
export function ProductVariants({ product }: { product: Row }) {
	const toast = useAppToast();
	const [sku, setSku] = useState("");
	const [label, setLabel] = useState("");
	const [barcode, setBarcode] = useState("");
	const [errors, setErrors] = useState<Record<string, string>>({});
	const fresh = useApiGet<Row>(`/catalog/products/${product.id}`);
	const variants: Row[] = (fresh.data?.variants as Row[]) ?? product.variants ?? [];
	const add = useApiMutation<Row, Row>({
		method: "POST",
		path: `/catalog/products/${product.id}/variants`,
		invalidate: ["/catalog/products"],
		onSuccess: () => {
			setSku("");
			setLabel("");
			setBarcode("");
			toast.success("Variant added.");
		},
	});
	const cols: TableColumn<Row>[] = [
		{ key: "sku", header: "SKU", cell: (v) => <span className="font-mono text-xs">{v.sku}</span> },
		{ key: "label", header: "Label", cell: (v) => v.label ?? v.name ?? "–" },
		{ key: "barcodes", header: "Barcodes", cell: (v) => (Array.isArray(v.barcodes) ? v.barcodes.map((b: Row | string) => (typeof b === "string" ? b : b.barcode)).join(", ") : (v.barcode ?? "–")) },
	];
	return (
		<Panel title="Variants">
			<Table caption="Variants" columns={cols} rows={variants} getRowKey={(v, i) => String(v.id ?? i)} loading={fresh.isLoading} empty={<p className="text-sm text-text-500">No variants yet. Add the first one below.</p>} />
			<Gate perm="catalog.manage">
				<form
					noValidate
					className="grid gap-3 border-t border-text-100 pt-3 sm:grid-cols-3"
					onSubmit={(e) => {
						e.preventDefault();
						if (!sku.trim()) return setErrors({ sku: "SKU is required." });
						setErrors({});
						add.mutate(
							{ body: { sku: sku.trim(), ...(label && { label }), ...(barcode && { barcodes: [barcode.trim()] }) } },
							{
								onError: (err) => {
									if (err.fields.length) setErrors(err.fieldMap());
									else toast.error(describeError(err));
								},
							},
						);
					}}
				>
					<Field label="SKU" required error={errors.sku}>
						<Input value={sku} onChange={(e) => setSku(e.target.value)} />
					</Field>
					<Field label="Label" helper="e.g. Large, Red" error={errors.label}>
						<Input value={label} onChange={(e) => setLabel(e.target.value)} />
					</Field>
					<Field label="Barcode" error={errors.barcodes}>
						<Input value={barcode} onChange={(e) => setBarcode(e.target.value)} />
					</Field>
					<div className="sm:col-span-3">
						<Button type="submit" size="sm" leftIcon={<Plus />} loading={add.isPending}>
							Add variant
						</Button>
					</div>
				</form>
			</Gate>
		</Panel>
	);
}

/* ── Price list items ─────────────────────────────────────────────────── */
export function PriceListItems({ list }: { list: Row }) {
	const toast = useAppToast();
	const items = useApiList(`/pricing/price-lists/${list.id}/items`, { current: true, limit: 100 });
	const [variantId, setVariantId] = useState("");
	const [price, setPrice] = useState("");
	const [from, setFrom] = useState("");
	const [errors, setErrors] = useState<Record<string, string>>({});
	const add = useApiMutation<Row, Row>({
		method: "POST",
		path: `/pricing/price-lists/${list.id}/items`,
		invalidate: [`/pricing/price-lists/${list.id}`],
		onSuccess: () => {
			setVariantId("");
			setPrice("");
			toast.success("Price added. It is a new dated row; earlier prices are kept.");
		},
	});
	const cols: TableColumn<Row>[] = [
		{ key: "variant", header: "Item", cell: (r) => r.sku ?? r.variant_id },
		{ key: "price", header: "Price", align: "right", cell: (r) => renderValue("money", r.price) },
		{ key: "from", header: "Effective from", cell: (r) => renderValue("datetime", r.effective_from) },
	];
	return (
		<Panel title="Current prices">
			<Table caption="Current prices" columns={cols} rows={items.data?.items ?? []} getRowKey={(r, i) => String(r.id ?? i)} loading={items.isLoading} empty={<p className="text-sm text-text-500">No prices yet.</p>} />
			<Gate perm="pricing.manage">
				<form
					noValidate
					className="grid gap-3 border-t border-text-100 pt-3 sm:grid-cols-2"
					onSubmit={(e) => {
						e.preventDefault();
						const errs: Record<string, string> = {};
						if (!variantId) errs.variant_id = "Pick an item.";
						if (!/^\d*\.?\d+$/.test(price)) errs.price = "Enter a price, e.g. 35.00.";
						setErrors(errs);
						if (Object.keys(errs).length) return;
						add.mutate(
							{ body: { variant_id: variantId, price, ...(from && { effective_from: from }) } },
							{ onError: (err) => (err.fields.length ? setErrors(err.fieldMap()) : toast.error(describeError(err))) },
						);
					}}
				>
					<FormField def={{ name: "variant_id", label: "Item", type: "variant", required: true }} value={variantId} error={errors.variant_id} onChange={(v) => setVariantId(String(v))} />
					<FormField def={{ name: "price", label: "New price", type: "money", required: true }} value={price} error={errors.price} onChange={(v) => setPrice(String(v))} />
					<FormField def={{ name: "effective_from", label: "Effective from", type: "date", helper: "Leave blank to start now." }} value={from} onChange={(v) => setFrom(String(v))} />
					<div className="flex items-end">
						<Button type="submit" size="sm" leftIcon={<Plus />} loading={add.isPending}>
							Add price
						</Button>
					</div>
				</form>
			</Gate>
		</Panel>
	);
}

/* ── Count entries ────────────────────────────────────────────────────── */
export function CountEntries({ count }: { count: Row }) {
	const toast = useAppToast();
	const qc = useQueryClient();
	const lines: Row[] = count.lines ?? count.entries ?? [];
	const editable = count.status === "counting";
	const [counted, setCounted] = useState<Record<string, string>>({});
	const [busy, setBusy] = useState(false);
	if (!["counting", "submitted", "posted"].includes(String(count.status))) return null;

	const value = (l: Row) => counted[String(l.variant_id)] ?? (l.counted_qty ?? "");
	const variance = (l: Row) => (value(l) === "" ? null : dec(value(l)).minus(dec(l.system_qty ?? 0)));
	const cols: TableColumn<Row>[] = [
		{ key: "sku", header: "Item", cell: (l) => l.sku ?? l.name ?? l.variant_id },
		{ key: "system", header: "System", align: "right", cell: (l) => renderValue("qty", l.system_qty) },
		{
			key: "counted",
			header: "Counted",
			align: "right",
			cell: (l) =>
				editable ? (
					<Input className="ml-auto h-8 w-28 text-right tabular-nums" inputMode="decimal" aria-label={`Counted quantity for ${l.sku ?? l.variant_id}`} value={String(value(l))} onChange={(e) => setCounted((c) => ({ ...c, [String(l.variant_id)]: e.target.value }))} />
				) : (
					renderValue("qty", l.counted_qty)
				),
		},
		{ key: "var", header: "Variance", align: "right", cell: (l) => { const v = variance(l); return v === null ? "–" : <span className={v.isZero() ? "" : v.isNegative() ? "font-semibold text-danger" : "font-semibold text-brand-fg"}>{v.toFixed(3)}</span>; } },
	];
	async function save() {
		const entries = Object.entries(counted).filter(([, v]) => v !== "").map(([variant_id, v]) => ({ variant_id, counted_qty: toQty(v) }));
		if (!entries.length) return;
		setBusy(true);
		try {
			await api(`/inventory/counts/${count.id}/entries`, { method: "PUT", body: { entries } });
			await invalidateApi(qc, "/inventory/counts");
			toast.success("Counts saved.");
		} catch (e) {
			toast.error(describeError(e));
		} finally {
			setBusy(false);
		}
	}
	return (
		<Panel title="Counted quantities" action={editable ? <Button size="sm" onClick={save} loading={busy} disabled={Object.keys(counted).length === 0}>Save counts</Button> : undefined}>
			<Table caption="Count entries" columns={cols} rows={lines} getRowKey={(l, i) => String(l.variant_id ?? i)} empty={<p className="text-sm text-text-500">No lines on this count.</p>} />
		</Panel>
	);
}

/* ── Role permission matrix ───────────────────────────────────────────── */
const ALL_PERMS = PERMISSION_AREAS.flatMap((a) => a.permissions);

export function RolePermissions({ role }: { role: Row }) {
	const toast = useAppToast();
	const full = useApiGet<Row>(`/iam/roles/${role.id}`);
	const current = useMemo<string[]>(() => ((full.data?.permissions ?? role.permissions ?? []) as (string | Row)[]).map((p) => (typeof p === "string" ? p : String(p.key ?? p.code))), [full.data, role.permissions]);
	const [draft, setDraft] = useState<Set<string>>();
	const [q, setQ] = useState("");
	const [review, setReview] = useState(false);
	const selected = useMemo(() => draft ?? new Set(current), [draft, current]);
	const save = useApiMutation<Row, Row>({ method: "PUT", path: `/iam/roles/${role.id}/permissions`, invalidate: ["/iam/roles"], onSuccess: () => { setDraft(undefined); setReview(false); toast.success("Permissions saved."); } });

	// Rows are modules (the part before the dot), columns are the actions found across them.
	const modules = useMemo(() => {
		const m = new Map<string, Set<string>>();
		for (const p of ALL_PERMS) {
			const [mod, ...rest] = p.split(".");
			m.set(mod, (m.get(mod) ?? new Set()).add(rest.join(".")));
		}
		return [...m.entries()];
	}, []);
	const actions = useMemo(() => [...new Set(modules.flatMap(([, a]) => [...a]))], [modules]);
	const shown = modules.filter(([mod]) => !q.trim() || mod.includes(q.trim().toLowerCase()));

	const set = (keys: string[], on: boolean) => {
		const next = new Set(selected);
		for (const k of keys) {
			if (on) next.add(k);
			else next.delete(k);
		}
		setDraft(next);
	};
	const added = [...selected].filter((p) => !current.includes(p));
	const removed = current.filter((p) => !selected.has(p));

	return (
		<Panel title="Permissions" action={<Gate perm="iam.manage"><Button size="sm" disabled={!draft || (added.length === 0 && removed.length === 0)} onClick={() => setReview(true)}>Review changes</Button></Gate>}>
			{full.isLoading ? <p className="text-sm text-text-500">Loading…</p> : (
				<div className="space-y-3">
					<Input className="h-9" placeholder="Filter modules" aria-label="Filter modules" value={q} onChange={(e) => setQ(e.target.value)} />
					<div className="overflow-x-auto rounded-lg border border-text-200">
						<table className="w-full text-sm">
							<caption className="sr-only">Permissions by module and action</caption>
							<thead>
								<tr className="bg-text-50 text-left text-xs font-semibold uppercase tracking-wide text-text-500">
									<th scope="col" className="px-3 py-2">Module</th>
									{actions.map((a) => <th key={a} scope="col" className="px-2 py-2 text-center">{a.replace(/_/g, " ")}</th>)}
									<th scope="col" className="px-3 py-2 text-center">All</th>
								</tr>
							</thead>
							<tbody>
								{shown.map(([mod, acts]) => {
									const keys = [...acts].map((a) => `${mod}.${a}`);
									const n = keys.filter((k) => selected.has(k)).length;
									return (
										<tr key={mod} className="border-t border-text-100">
											<th scope="row" className="px-3 py-2 text-left font-medium capitalize text-text-800">{mod.replace(/_/g, " ")}</th>
											{actions.map((a) => (
												<td key={a} className="px-2 py-2 text-center">
													{acts.has(a) ? <Checkbox size="sm" aria-label={`${mod} ${a}`} checked={selected.has(`${mod}.${a}`)} onCheckedChange={(c) => set([`${mod}.${a}`], c)} className="justify-center" /> : <span aria-hidden className="text-text-300">·</span>}
												</td>
											))}
											<td className="px-3 py-2 text-center"><Checkbox size="sm" aria-label={`All ${mod}`} checked={n === keys.length} indeterminate={n > 0 && n < keys.length} onCheckedChange={(c) => set(keys, c)} className="justify-center" /></td>
										</tr>
									);
								})}
								{shown.length === 0 && <tr><td colSpan={actions.length + 2} className="px-3 py-6 text-center text-text-500">No module matches.</td></tr>}
							</tbody>
						</table>
					</div>
				</div>
			)}
			<ConfirmDialog open={review} onCancel={() => setReview(false)} tone="warning" title="Save these permission changes?" confirmLabel="Save permissions"
				description={`This changes what everyone with the ${role.name ?? role.code} role can do.`}
				onConfirm={async () => { await save.mutateAsync({ body: { permissions: [...selected] } }).catch((e) => { toast.error(describeError(e)); throw e; }); }}
				details={[
					{ label: "Adding", value: added.length ? <span className="text-green-700">{added.join(", ")}</span> : "nothing" },
					{ label: "Removing", value: removed.length ? <span className="text-danger">{removed.join(", ")}</span> : "nothing" },
				]} />
		</Panel>
	);
}

/* ── Membership role assignments ──────────────────────────────────────── */
export function MembershipRoles({ membership }: { membership: Row }) {
	const toast = useAppToast();
	const qc = useQueryClient();
	const path = `/iam/memberships/${membership.id}/roles`;
	const assigned = useApiList(path, { limit: 100 });
	const [roleId, setRoleId] = useState("");
	const [unitId, setUnitId] = useState("");
	const assign = useApiMutation<Row, Row>({ method: "POST", path, invalidate: [path], onSuccess: () => { setRoleId(""); toast.success("Role assigned."); } });
	const cols: TableColumn<Row>[] = [
		{ key: "role", header: "Role", cell: (a) => a.role_name ?? a.role?.name ?? a.role_id },
		{ key: "unit", header: "Scope", cell: (a) => a.org_unit_name ?? a.org_unit?.name ?? a.org_unit_id ?? "Whole organisation" },
		{
			key: "x",
			header: <span className="sr-only">Revoke</span>,
			align: "right",
			cell: (a) => (
				<Gate perm="iam.manage">
					<IconButton variant="ghost" tone="destructive" size="sm" icon={<Trash2 />} aria-label="Revoke role" onClick={async () => {
						try {
							await api(`${path}/${a.id}`, { method: "DELETE" });
							await invalidateApi(qc, path);
							toast.success("Role revoked.");
						} catch (e) {
							toast.error(describeError(e));
						}
					}} />
				</Gate>
			),
		},
	];
	return (
		<Panel title="Role assignments">
			<Table caption="Role assignments" columns={cols} rows={assigned.data?.items ?? []} getRowKey={(a, i) => String(a.id ?? i)} loading={assigned.isLoading} empty={<p className="text-sm text-text-500">No roles assigned. This user can sign in but can&apos;t do anything yet.</p>} />
			<Gate perm="iam.manage">
				<form className="grid gap-3 border-t border-text-100 pt-3 sm:grid-cols-2" noValidate onSubmit={(e) => { e.preventDefault(); if (!roleId) return toast.error("Pick a role."); assign.mutate({ body: { role_id: roleId, ...(unitId && { org_unit_id: unitId }) } }, { onError: (err) => toast.error(describeError(err)) }); }}>
					<FormField def={{ name: "role_id", label: "Role", type: "lookup", lookup: { path: "/iam/roles" }, required: true }} value={roleId} onChange={(v) => setRoleId(String(v))} />
					<FormField def={{ name: "org_unit_id", label: "Scope (org unit)", type: "lookup", lookup: { path: "/org/units" }, helper: "Leave blank for the whole organisation." }} value={unitId} onChange={(v) => setUnitId(String(v))} />
					<div className="sm:col-span-2"><Button type="submit" size="sm" leftIcon={<Plus />} loading={assign.isPending}>Assign role</Button></div>
				</form>
			</Gate>
		</Panel>
	);
}

/* ── Webhook deliveries ───────────────────────────────────────────────── */
export function WebhookDeliveries({ webhook }: { webhook: Row }) {
	const q = useApiList(`/integration/webhooks/${webhook.id}/deliveries`, { limit: 25 });
	const cols: TableColumn<Row>[] = [
		{ key: "at", header: "When", cell: (d) => formatDateTime(d.created_at ?? d.delivered_at) },
		{ key: "event", header: "Event", cell: (d) => d.event_type ?? d.event },
		{ key: "status", header: "Status", cell: (d) => renderValue("status", d.status) },
		{ key: "attempts", header: "Attempts", align: "right", cell: (d) => d.attempts ?? d.attempt_count ?? "–" },
		{ key: "code", header: "Response", align: "right", cell: (d) => d.response_code ?? d.http_status ?? "–" },
	];
	return (
		<Panel title="Recent deliveries">
			<Table caption="Webhook deliveries" columns={cols} rows={q.data?.items ?? []} getRowKey={(d, i) => String(d.id ?? i)} loading={q.isLoading} empty={<p className="text-sm text-text-500">Nothing delivered yet.</p>} />
		</Panel>
	);
}

/* ── Audit diff ───────────────────────────────────────────────────────── */
export function AuditDiff({ row }: { row: Row }) {
	const before = (row.old_values ?? row.old_data ?? row.before ?? row.old) as Row | undefined;
	const after = (row.new_values ?? row.new_data ?? row.after ?? row.new) as Row | undefined;
	return (
		<Panel title="Changes">
			<JsonDiff before={before} after={after} />
			<dl className="grid grid-cols-2 gap-2 border-t border-text-100 pt-3 text-xs text-text-500">
				{[["User", row.user_email ?? row.user_id], ["Terminal", row.terminal_id], ["IP", row.ip ?? row.ip_address], ["Request ID", row.request_id]].filter(([, v]) => v).map(([k, v]) => (
					<div key={String(k)}><dt className="font-medium text-text-700">{k}</dt><dd className="break-all font-mono">{String(v)}</dd></div>
				))}
			</dl>
		</Panel>
	);
}

/* ── POS PIN ──────────────────────────────────────────────────────────── */
/** Sets or removes a member's POS PIN (4-8 digits). The member needs an employee code first. */
export function PinPanel({ membership }: { membership: Row }) {
	const toast = useAppToast();
	const qc = useQueryClient();
	const [pin, setPin] = useState("");
	const [error, setError] = useState<string>();
	const [busy, setBusy] = useState(false);
	const path = `/iam/memberships/${membership.id}/pin`;
	if (!membership.employee_code)
		return <Panel title="POS PIN"><p className="text-sm text-text-500">Give this person an employee code first (Edit), then you can set a PIN.</p></Panel>;
	async function save(remove: boolean) {
		if (!remove && !/^\d{4,8}$/.test(pin)) return setError("Use 4 to 8 digits.");
		setBusy(true);
		setError(undefined);
		try {
			await api(path, { method: remove ? "DELETE" : "PUT", body: remove ? undefined : { pin }, idempotencyKey: remove ? undefined : crypto.randomUUID() });
			await invalidateApi(qc, "/iam/memberships");
			setPin("");
			toast.success(remove ? "PIN removed." : "PIN saved.");
		} catch (e) {
			setError(describeError(e)); // weak PINs such as 1111 or 1234 are rejected with 422
		} finally {
			setBusy(false);
		}
	}
	return (
		<Panel title="POS PIN" action={membership.has_pin ? <span className="text-xs font-medium text-green-700">PIN set</span> : <span className="text-xs text-text-500">No PIN</span>}>
			<Gate perm="iam.manage">
				<div className="flex flex-wrap items-end gap-2">
					<Field label={membership.has_pin ? "New PIN" : "PIN"} error={error} className="min-w-40 flex-1">
						<Input type="password" inputMode="numeric" autoComplete="new-password" maxLength={8} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} />
					</Field>
					<Button size="sm" onClick={() => save(false)} loading={busy} disabled={pin.length < 4}>Save PIN</Button>
					{membership.has_pin && <Button size="sm" variant="secondary" tone="destructive" onClick={() => save(true)} disabled={busy}>Remove</Button>}
				</div>
			</Gate>
		</Panel>
	);
}

"use client";

// The tenant tabs added with billing (Frontend-Build.md §11.1–11.2): Subscription,
// Deal (limits and add-ons), Usage, and Settings. Billing is manual: the console
// records payments, nothing charges cards.
import { useQueryClient } from "@tanstack/react-query";
import { Ban, CalendarPlus, CreditCard, RefreshCw, RotateCcw } from "lucide-react";
import { useEffect, useState } from "react";
import { api, describeError } from "@/shared/api/client";
import { invalidateApi, useApiGet, useApiList } from "@/shared/api/hooks";
import { Gate } from "@/shared/auth/session";
import { formatDate, formatDateTime, humanize, todayISO } from "@/shared/lib/format";
import { formatMoney } from "@/shared/lib/money";
import { uuidv7 } from "@/shared/lib/uuid";
import { FormField, buildBody, initialValues, validate, type Values } from "@/shared/screens/form";
import type { FieldDef, Row } from "@/shared/screens/types";
import { Button } from "@/shared/ui/Button";
import { Callout } from "@/shared/ui/Callout";
import { Checkbox } from "@/shared/ui/Checkbox";
import { DetailsCard, ReviewField } from "@/shared/ui/DetailsCard";
import { Dialog } from "@/shared/ui/Dialog";
import { Field } from "@/shared/ui/Field";
import { Input } from "@/shared/ui/Input";
import { StatusBadge } from "@/shared/ui/StatusBadge";
import { Table, type TableColumn } from "@/shared/ui/Table";
import { Timeline, TimelineItem } from "@/shared/ui/Timeline";
import { useAppToast } from "@/shared/ui/ToastContainer";

const NONE: Row = {};
const MODULES = ["fnb", "loyalty", "lot_tracking", "serial_tracking", "multi_currency", "franchise", "fiscal_ph_bir"];

function Section({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
	return (
		<section className="space-y-3 rounded-xl border border-text-200 bg-surface p-4 sm:p-5">
			<div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-base font-semibold text-text-900">{title}</h3>{action}</div>
			{children}
		</section>
	);
}

/** A small form in a dialog: validate, show server field errors, send once with an Idempotency-Key. */
function FormDialog({ title, description, fields, submitLabel, destructive, initial, onClose, onSubmit }: { title: string; description?: string; fields: FieldDef[]; submitLabel: string; destructive?: boolean; initial?: Row; onClose: () => void; onSubmit: (body: Row, key: string) => Promise<void> }) {
	const [values, setValues] = useState<Values>(() => initialValues(fields, initial));
	const [errors, setErrors] = useState<Record<string, string>>({});
	const [error, setError] = useState<string>();
	const [busy, setBusy] = useState(false);
	const [key] = useState(uuidv7);
	async function go(e: React.FormEvent) {
		e.preventDefault();
		const errs = validate(fields, values);
		setErrors(errs);
		if (Object.keys(errs).length) return;
		setBusy(true);
		setError(undefined);
		try {
			await onSubmit(buildBody(fields, values), key);
			onClose();
		} catch (err) {
			const ae = err as { fieldMap?: () => Record<string, string>; fields?: unknown[] };
			if (ae.fields?.length && ae.fieldMap) setErrors(ae.fieldMap());
			setError(describeError(err));
		} finally {
			setBusy(false);
		}
	}
	return (
		<Dialog open onClose={busy ? undefined : onClose} size="md" title={title} description={description}
			footer={<><Button variant="neutral" onClick={onClose} disabled={busy}>Cancel</Button><Button type="submit" form="billing-form" tone={destructive ? "destructive" : "default"} loading={busy}>{submitLabel}</Button></>}>
			<form id="billing-form" noValidate onSubmit={go} className="flex flex-col gap-4">
				{error && <Callout tone="danger">{error}</Callout>}
				{fields.map((f) => <FormField key={f.name} def={f} value={values[f.name]} error={errors[f.name]} onChange={(v) => setValues((s) => ({ ...s, [f.name]: v }))} />)}
			</form>
		</Dialog>
	);
}

/* ── Subscription ───────────────────────────────────────────────────── */
type Dlg = "plan" | "extend" | "cancel" | "reactivate" | "payment" | undefined;

export function SubscriptionTab({ id }: { id: string }) {
	const toast = useAppToast();
	const qc = useQueryClient();
	const path = `/platform/tenants/${id}/subscription`;
	const sub = useApiGet<Row>(path);
	const plans = useApiList("/platform/plans", { limit: 100 });
	const [dlg, setDlg] = useState<Dlg>();
	const cur: Row = sub.data?.current ?? {};
	const events: Row[] = sub.data?.events ?? [];
	const payments: Row[] = sub.data?.payments ?? [];
	const history: Row[] = sub.data?.history ?? [];
	const refresh = () => Promise.all([invalidateApi(qc, path), invalidateApi(qc, `/platform/tenants/${id}`), invalidateApi(qc, "/platform/subscriptions")]);

	const post = (suffix: string, method: "POST" | "PUT" = "POST") => async (raw: Row, key: string) => {
		// The API parses full timestamps: a bare date becomes midnight (paid_at) or end of day (period ends).
		const body: Row = { ...raw };
		for (const k of ["until", "current_period_end", "paid_at"]) if (typeof body[k] === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body[k])) body[k] = `${body[k]}T${k === "paid_at" ? "00:00:00" : "23:59:59"}Z`;
		await api(`${suffix}`, { method, body, idempotencyKey: key });
		await refresh();
		toast.success("Saved.");
	};
	const planOptions = (plans.data?.items ?? []).filter((p) => p.is_active !== false || p.code === cur.plan_code).map((p) => ({ value: String(p.code), label: `${p.name ?? p.code}` }));
	const status = String(cur.status ?? "");
	const live = !["cancelled", "expired"].includes(status);

	const payCols: TableColumn<Row>[] = [
		{ key: "d", header: "Paid", cell: (p) => formatDate(String(p.paid_at ?? "").slice(0, 10)) },
		{ key: "a", header: "Amount", align: "right", cell: (p) => <span className="tabular-nums">{formatMoney(p.amount, p.currency_code ?? "PHP")}</span> },
		{ key: "p", header: "Periods", align: "right", cell: (p) => p.periods ?? "–" },
		{ key: "m", header: "Method", cell: (p) => humanize(String(p.method ?? "")) },
		{ key: "r", header: "Reference", cell: (p) => p.reference ?? "–" },
		{ key: "b", header: "Recorded by", cell: (p) => p.recorded_by_email ?? "–" },
	];

	return (
		<div className="space-y-4">
			{sub.isError && <Callout tone="danger">{describeError(sub.error)}</Callout>}
			{!sub.isLoading && !sub.data?.current && <Callout tone="info">This tenant has no subscription yet. Use Change plan to give it one.</Callout>}
			{status === "past_due" && <Callout tone="warning">Past due. The tenant keeps working until {formatDate(String(cur.grace_ends_at ?? "").slice(0, 10))}. After that the subscription expires and the tenant is suspended.</Callout>}
			<Section title="Current subscription" action={
				<Gate perm="console.billing">
					<div className="flex flex-wrap gap-2">
						<Button size="sm" variant="secondary" leftIcon={<RefreshCw />} onClick={() => setDlg("plan")}>Change plan</Button>
						<Button size="sm" variant="secondary" leftIcon={<CalendarPlus />} disabled={!live} onClick={() => setDlg("extend")}>Extend</Button>
						<Button size="sm" leftIcon={<CreditCard />} onClick={() => setDlg("payment")}>Record payment</Button>
						{live ? <Button size="sm" variant="secondary" tone="destructive" leftIcon={<Ban />} onClick={() => setDlg("cancel")}>Cancel</Button> : <Button size="sm" variant="secondary" leftIcon={<RotateCcw />} onClick={() => setDlg("reactivate")}>Reactivate</Button>}
					</div>
				</Gate>
			}>
				{sub.isLoading ? <p className="text-sm text-text-500">Loading…</p> : (
					<DetailsCard title="Plan" columns={3}>
						<ReviewField label="Plan" value={String(cur.plan_name ?? cur.plan_code ?? "–")} />
						<ReviewField label="Status" value={status ? <StatusBadge status={status.replace(/_/g, " ")} size="sm" /> : "–"} />
						<ReviewField label="Price" value={cur.price !== undefined ? formatMoney(cur.price, cur.currency_code ?? "PHP") : "–"} />
						<ReviewField label="Period ends" value={formatDate(String(cur.current_period_end ?? "").slice(0, 10))} />
						<ReviewField label="Grace ends" value={status === "past_due" ? formatDate(String(cur.grace_ends_at ?? "").slice(0, 10)) : "–"} tone={status === "past_due" ? "danger" : "default"} />
						<ReviewField label="Cancels" value={cur.cancel_at_period_end ? "At period end" : cur.cancelled_at ? `Cancelled ${formatDate(String(cur.cancelled_at).slice(0, 10))}` : "No"} />
					</DetailsCard>
				)}
			</Section>

			<Section title="Activity">
				{events.length === 0 ? <p className="text-sm text-text-500">Nothing yet.</p> : (
					<Timeline>
						{events.map((e, i) => (
							<TimelineItem key={String(e.id ?? i)} date={formatDateTime(e.created_at ?? e.at)} status={i === 0 ? "current" : "done"}>
								<span className="font-medium">{humanize(String(e.event))}</span>
								<span className="text-text-500"> · {e.actor_email ?? "lifecycle"}</span>
								{e.from_status && e.to_status && e.from_status !== e.to_status ? <span className="block text-sm text-text-500">{humanize(String(e.from_status))} → {humanize(String(e.to_status))}</span> : null}
								{e.details?.reason ?? e.details?.note ? <span className="block text-sm text-text-500">{String(e.details.reason ?? e.details.note)}</span> : null}
							</TimelineItem>
						))}
					</Timeline>
				)}
			</Section>

			<Section title="Payments"><Table caption="Payments" columns={payCols} rows={payments} getRowKey={(p, i) => String(p.id ?? i)} loading={sub.isLoading} empty={<p className="text-sm text-text-500">No payments recorded.</p>} /></Section>
			{history.length > 0 && <Section title="Plan history"><ul className="divide-y divide-text-100 text-sm">{history.map((h, i) => <li key={String(h.id ?? i)} className="flex justify-between gap-3 py-2"><span>{String(h.plan_name ?? h.plan_code)}</span><span className="text-text-500">{humanize(String(h.status))} · {formatDate(String(h.current_period_start ?? "").slice(0, 10))} to {formatDate(String(h.current_period_end ?? "").slice(0, 10))}</span></li>)}</ul></Section>}

			{dlg === "plan" && <FormDialog title="Change plan" description="Switching plans can change limits and modules." submitLabel="Change plan" onClose={() => setDlg(undefined)} initial={{ plan_code: cur.plan_code }}
				fields={[{ name: "plan_code", label: "Plan", type: "select", options: planOptions, required: true }, { name: "status", label: "Status", type: "select", options: ["trialing", "active", "past_due", "cancelled", "expired"].map((v) => ({ value: v, label: humanize(v) })), helper: "Leave blank to keep the current status." }, { name: "current_period_end", label: "Period ends", type: "date" }, { name: "apply_modules", label: "Also switch on the plan's modules", type: "checkbox", helper: "It never switches any module off." }]}
				onSubmit={post(path, "PUT")} />}
			{dlg === "extend" && <FormDialog title="Extend the period" submitLabel="Extend" onClose={() => setDlg(undefined)} fields={[{ name: "until", label: "Extend until", type: "date", required: true }, { name: "reason", label: "Reason", required: true, helper: "At least 3 characters. It is kept in the activity log." }]} onSubmit={post(`${path}/extend`)} />}
			{dlg === "cancel" && <FormDialog title="Cancel the subscription" description="Cancelling immediately suspends the tenant. Cancelling at period end lets them finish what they paid for." submitLabel="Cancel subscription" destructive onClose={() => setDlg(undefined)} initial={{ at_period_end: true }} fields={[{ name: "at_period_end", label: "Cancel at the end of the period", type: "checkbox", helper: "Untick to cancel and suspend the tenant now." }, { name: "reason", label: "Reason", required: true, helper: "At least 3 characters." }]} onSubmit={post(`${path}/cancel`)} />}
			{dlg === "reactivate" && <FormDialog title="Reactivate" description="Brings the subscription back. A suspension caused by billing or cancellation is lifted." submitLabel="Reactivate" onClose={() => setDlg(undefined)} fields={[{ name: "current_period_end", label: "New period end", type: "date", helper: "Optional." }]} onSubmit={post(`${path}/reactivate`)} />}
			{dlg === "payment" && <FormDialog title="Record a payment" description="Extends the period and lifts a billing or cancelled suspension (never a manual one)." submitLabel="Record payment" onClose={() => setDlg(undefined)} initial={{ currency_code: cur.currency_code ?? "PHP", periods: "1", paid_at: todayISO(), amount: cur.price }}
				fields={[{ name: "amount", label: "Amount", type: "money", required: true }, { name: "currency_code", label: "Currency", required: true }, { name: "periods", label: "Periods covered", type: "integer", required: true }, { name: "method", label: "Method", type: "select", options: ["bank_transfer", "card", "ewallet", "cash", "check", "other"].map((v) => ({ value: v, label: humanize(v) })), required: true }, { name: "reference", label: "Reference" }, { name: "paid_at", label: "Paid on", type: "date", required: true }, { name: "notes", label: "Notes", type: "textarea" }]}
				onSubmit={post(`/platform/tenants/${id}/payments`)} />}
		</div>
	);
}

/* ── Deal: per-tenant limits and add-ons ────────────────────────────── */
const LIMITS = [["max_locations", "Stores and warehouses", "Enforced"], ["max_terminals", "Terminals", "Enforced"], ["max_staff", "Staff", "Reported only"]] as const;

export function DealTab({ id }: { id: string }) {
	const toast = useAppToast();
	const qc = useQueryClient();
	const path = `/platform/tenants/${id}/subscription`;
	const sub = useApiGet<Row>(path);
	const cur: Row = sub.data?.current ?? NONE;
	const usage = useApiGet<Row>(`/platform/tenants/${id}/usage`);
	const plans = useApiList("/platform/plans", { limit: 100 });
	const plan: Row = (plans.data?.items ?? []).find((p) => p.code === cur.plan_code)?.limits ?? {};
	const [limits, setLimits] = useState<Record<string, string>>({});
	const [addons, setAddons] = useState<string[]>([]);
	const [notes, setNotes] = useState("");
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string>();
	const [key, setKey] = useState(uuidv7);
	const [loaded, setLoaded] = useState(false);

	useEffect(() => {
		if (!sub.data || loaded) return;
		const o: Row = cur.limit_overrides ?? {};
		// eslint-disable-next-line react-hooks/set-state-in-effect
		setLimits(Object.fromEntries(LIMITS.map(([k]) => [k, o[k] === null || o[k] === undefined ? "" : String(o[k])])));
		setAddons(Array.isArray(cur.addon_modules) ? cur.addon_modules : []);
		setNotes(String(cur.notes ?? ""));
		setLoaded(true);
	}, [sub.data, cur, loaded]);

	async function save() {
		const overrides: Record<string, number | null> = {};
		for (const [k, label] of LIMITS) {
			const v = (limits[k] ?? "").trim();
			if (v && !/^\d+$/.test(v)) return setError(`${label}: enter a whole number, or leave blank to use the plan's limit.`);
			overrides[k] = v ? Number(v) : null; // null removes the override
		}
		setBusy(true);
		setError(undefined);
		try {
			await api(`${path}/limits`, { method: "PUT", body: { limit_overrides: overrides, addon_modules: addons, notes: notes.trim() || undefined }, idempotencyKey: key });
			setKey(uuidv7());
			await Promise.all([invalidateApi(qc, path), invalidateApi(qc, `/platform/tenants/${id}`)]);
			toast.success("Deal saved.");
		} catch (e) {
			setError(describeError(e));
		} finally {
			setBusy(false);
		}
	}

	return (
		<Section title="Deal: limits and add-ons" action={<Gate perm="console.billing"><Button size="sm" loading={busy} onClick={save}>Save deal</Button></Gate>}>
			<p className="text-sm text-text-500">Overrides sit on top of the plan for this tenant only. Leave a limit blank to use the plan&apos;s.</p>
			{error && <Callout tone="danger">{error}</Callout>}
			<Gate perm="console.billing" fallback={<Callout tone="info">Only billing and super admins can change a tenant&apos;s deal.</Callout>}>
				<div className="grid gap-4 sm:grid-cols-3">
					{LIMITS.map(([k, label, note]) => (
						<Field key={k} label={label} helper={`Plan: ${plan[k] ?? "no limit"} · Now: ${usage.data?.limits?.[k] ?? "no limit"} · ${note}`}>
							<Input inputMode="numeric" value={limits[k] ?? ""} placeholder={String(plan[k] ?? "plan limit")} onChange={(e) => setLimits((s) => ({ ...s, [k]: e.target.value.replace(/\D/g, "") }))} />
						</Field>
					))}
				</div>
				<fieldset className="space-y-2">
					<legend className="mb-1 text-sm font-medium text-text-900">Add-on modules</legend>
					<p className="text-sm text-text-500">A module can be switched on only if it is in the plan or an add-on. This list replaces the current one.</p>
					<div className="grid gap-2 sm:grid-cols-2">{MODULES.map((m) => <Checkbox key={m} label={humanize(m)} checked={addons.includes(m)} onCheckedChange={(c) => setAddons((a) => (c ? [...a, m] : a.filter((x) => x !== m)))} />)}</div>
				</fieldset>
				<Field label="Notes"><Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Founding customer: 2 free terminals" /></Field>
			</Gate>
		</Section>
	);
}

/* ── Usage ──────────────────────────────────────────────────────────── */
function Bar({ label, used, limit, soft }: { label: string; used: number; limit?: number | null; soft?: boolean }) {
	const pct = limit ? Math.min(100, Math.round((used / limit) * 100)) : 0;
	const over = !!limit && used > limit;
	return (
		<div>
			<div className="mb-1 flex justify-between text-sm"><span className="font-medium text-text-900">{label}</span><span className={`tabular-nums ${over ? "font-semibold text-danger" : "text-text-600"}`}>{used}{limit ? ` of ${limit}` : " (no limit)"}{over && (soft ? " · over (soft limit)" : " · over limit")}</span></div>
			<div className="h-2.5 overflow-hidden rounded-full bg-text-100" role="img" aria-label={`${label}: ${used}${limit ? ` of ${limit}` : ""}`}>
				<div className={`h-full rounded-full ${over ? "bg-danger" : pct > 80 ? "bg-amber-500" : "bg-brand"}`} style={{ width: `${limit ? pct : 4}%` }} />
			</div>
		</div>
	);
}

const METER_LABELS: Record<string, string> = { max_locations: "Stores and warehouses", locations: "Stores and warehouses", max_terminals: "Terminals", terminals: "Terminals", max_staff: "Staff", staff: "Staff" };

export function UsageTab({ id }: { id: string }) {
	const u = useApiGet<Row>(`/platform/tenants/${id}/usage`);
	if (u.isError) return <Callout tone="danger">{describeError(u.error)}</Callout>;
	if (!u.data) return <p className="text-sm text-text-500">Loading…</p>;
	const d = u.data;
	const limits: Record<string, number | null> = d.limits ?? {};
	const used: Record<string, number> = d.used ?? {};
	const over: string[] = d.over_limit ?? [];
	const mods: { enabled?: string[]; allowed?: string[] | null; outside_plan?: string[] } = d.modules ?? {};
	const sales: Row[] = d.sales ?? [];
	// A meter exists for every counted thing; its limit is keyed max_<name> or <name>.
	const meters = Object.keys(used).map((k) => ({ key: k, limit: limits[`max_${k}`] ?? limits[k] ?? null }));
	const hardOver = over.filter((k) => !/staff/.test(k));
	return (
		<div className="space-y-4">
			{d.limited === false && <Callout tone="info">This tenant has no live subscription, so nothing is limited.</Callout>}
			<Section title="Used vs limit">
				<div className="space-y-4">{meters.map((m) => <Bar key={m.key} label={METER_LABELS[m.key] ?? humanize(m.key)} used={Number(used[m.key])} limit={m.limit} soft={/staff/.test(m.key)} />)}</div>
				{hardOver.length > 0 && <Callout tone="danger">Over a limit the API enforces ({hardOver.map((k) => METER_LABELS[k] ?? humanize(k)).join(", ")}). New stores or terminals are refused until they upgrade or free one up.</Callout>}
			</Section>
			<Section title="Activity">
				<DetailsCard title="Sales" columns={3}>
					{["today", "30d"].flatMap((w) => sales.filter((x) => x.window === w).map((x) => (
						<ReviewField key={`${w}-${x.currency_code}`} label={`${w === "today" ? "Today" : "Last 30 days"} (${x.currency_code})`} value={<span className="tabular-nums">{formatMoney(String(x.total), String(x.currency_code))} <span className="text-text-500">· {String(x.count)} sales</span></span>} />
					)))}
					<ReviewField label="Last sale" value={d.last_sale_at ? formatDateTime(d.last_sale_at) : "–"} />
					<ReviewField label="Last device seen" value={d.last_device_seen_at ? formatDateTime(d.last_device_seen_at) : "–"} />
				</DetailsCard>
				{sales.length === 0 && <p className="text-sm text-text-500">No completed sales yet.</p>}
			</Section>
			<Section title="Modules">
				<ul className="divide-y divide-text-100">
					{(mods.enabled ?? []).map((m) => {
						const outside = (mods.outside_plan ?? []).includes(m);
						return (
							<li key={m} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
								<span className="font-medium text-text-900">{humanize(m)}</span>
								<span className="flex gap-2"><StatusBadge status="active" size="sm" />{outside && <StatusBadge status="Outside plan" tone="warning" size="sm" />}</span>
							</li>
						);
					})}
					{(mods.enabled ?? []).length === 0 && <li className="py-3 text-sm text-text-500">No modules enabled.</li>}
				</ul>
				{(mods.outside_plan ?? []).length > 0 && <Callout tone="warning">Some modules are on but no longer covered by the plan (for example after a downgrade). Add them to the Deal, or switch them off.</Callout>}
				{mods.allowed && <p className="text-xs text-text-500">Allowed by plan and add-ons: {mods.allowed.map(humanize).join(", ") || "none"}.</p>}
			</Section>
		</div>
	);
}

/* ── Settings ───────────────────────────────────────────────────────── */
export function SettingsTab({ id }: { id: string }) {
	const toast = useAppToast();
	const qc = useQueryClient();
	const catalog = useApiGet<Row[] | { settings: Row[] }>("/platform/settings/catalog");
	const mine = useApiGet<Row[] | { settings: Row[] }>(`/platform/tenants/${id}/settings`);
	const cat: Row[] = Array.isArray(catalog.data) ? catalog.data : (catalog.data?.settings ?? []);
	const raw: Row[] | Row = Array.isArray(mine.data) ? mine.data : (mine.data?.settings ?? mine.data ?? []);
	const values = new Map<string, Row>(Array.isArray(raw) ? raw.map((r) => [String(r.key), r]) : Object.entries(raw).map(([k, v]) => [k, { key: k, value: v }]));
	const [draft, setDraft] = useState<Record<string, string | boolean>>({});
	const [errors, setErrors] = useState<Record<string, string>>({});
	const [busy, setBusy] = useState<string>();
	const path = `/platform/tenants/${id}/settings`;

	async function save(s: Row) {
		const key = String(s.key);
		const isBool = s.type === "bool";
		const v = draft[key];
		let value: unknown = v;
		if (!isBool) {
			if (v === undefined || v === "") return;
			value = Number(v);
		}
		setBusy(key);
		try {
			await api(`${path}/${encodeURIComponent(key)}`, { method: "PUT", body: { value }, idempotencyKey: uuidv7() });
			await invalidateApi(qc, path);
			setDraft((d) => { const n = { ...d }; delete n[key]; return n; });
			setErrors((e) => ({ ...e, [key]: "" }));
			toast.success("Setting saved.");
		} catch (e) {
			// Wrong types or out-of-range values return 422 with fields[0].message.
			setErrors((er) => ({ ...er, [key]: (e as { fields?: { message: string }[] }).fields?.[0]?.message ?? describeError(e) }));
		} finally {
			setBusy(undefined);
		}
	}
	async function reset(key: string) {
		setBusy(key);
		try {
			await api(`${path}/${encodeURIComponent(key)}`, { method: "DELETE" });
			await invalidateApi(qc, path);
			setDraft((d) => { const n = { ...d }; delete n[key]; return n; });
			toast.success("Reset to default.");
		} catch (e) {
			toast.error(describeError(e));
		} finally {
			setBusy(undefined);
		}
	}

	return (
		<Section title="Tenant settings">
			<p className="text-sm text-text-500">Switches and numbers the tenant&apos;s own admins can also change. Values outside the allowed range are refused.</p>
			{cat.length === 0 && <p className="text-sm text-text-500">{catalog.isLoading ? "Loading…" : "No settings to show."}</p>}
			<ul className="divide-y divide-text-100">
				{cat.map((s) => {
					const key = String(s.key);
					const set = values.get(key);
					const isBool = s.type === "bool";
					const current = set && set.value !== undefined && set.value !== null && !set.is_default ? set.value : s.default;
					const isDefault = !set || set.is_default || set.value === undefined || set.value === null;
					const shown = draft[key] ?? (isBool ? Boolean(current) : String(current ?? ""));
					const dirty = draft[key] !== undefined;
					return (
						<li key={key} className="flex flex-wrap items-start justify-between gap-3 py-3">
							<div className="min-w-0 flex-1">
								<p className="flex items-center gap-2 text-sm font-medium text-text-900">{String(s.label ?? humanize(key.split(".").pop()!))} {isDefault && <span className="rounded-full bg-text-100 px-2 py-0.5 text-xs font-normal text-text-600">default</span>}</p>
								<p className="font-mono text-xs text-text-500">{key}</p>
								{s.description && <p className="text-xs text-text-500">{String(s.description)}</p>}
								{errors[key] && <p className="mt-1 text-sm text-danger" role="alert">{errors[key]}</p>}
							</div>
							<div className="flex items-center gap-2">
								{isBool ? <Checkbox aria-label={key} checked={Boolean(shown)} onCheckedChange={(c) => setDraft((d) => ({ ...d, [key]: c }))} />
									: <Input className="h-9 w-28 text-right tabular-nums" inputMode="numeric" aria-label={key} value={String(shown)} onChange={(e) => setDraft((d) => ({ ...d, [key]: e.target.value.replace(/[^\d.-]/g, "") }))} placeholder={s.min !== undefined || s.max !== undefined ? `${s.min ?? ""}–${s.max ?? ""}` : undefined} />}
								<Gate perm="console.settings">
									<Button size="xs" loading={busy === key} disabled={!dirty} onClick={() => save(s)}>Save</Button>
									{!isDefault && <Button size="xs" variant="ghost" onClick={() => reset(key)} disabled={busy === key}>Reset</Button>}
								</Gate>
							</div>
						</li>
					);
				})}
			</ul>
		</Section>
	);
}

"use client";

import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, ExternalLink, Link2, LifeBuoy, Unplug } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api, describeError, isApiError } from "@/shared/api/client";
import { invalidateApi, useApiGet, useApiList } from "@/shared/api/hooks";
import { AccessGuard, Gate } from "@/shared/auth/session";
import { DealTab, SettingsTab, SubscriptionTab, UsageTab } from "./TenantBilling";
import { formatDate, formatDateTime, humanize } from "@/shared/lib/format";
import { uuidv7 } from "@/shared/lib/uuid";
import { PairingCodeDialog } from "@/shared/screens/PairingCodeDialog";
import { renderValue } from "@/shared/screens/cells";
import type { Row } from "@/shared/screens/types";
import { Button } from "@/shared/ui/Button";
import { Callout } from "@/shared/ui/Callout";
import { Checkbox } from "@/shared/ui/Checkbox";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { Field } from "@/shared/ui/Field";
import { Input } from "@/shared/ui/Input";
import { JsonDiff } from "@/shared/ui/JsonDiff";
import { Select } from "@/shared/ui/Select";
import { StatusBadge } from "@/shared/ui/StatusBadge";
import { Table, type TableColumn } from "@/shared/ui/Table";
import { Tabs } from "@/shared/ui/Tabs";
import { useAppToast } from "@/shared/ui/ToastContainer";

const STATUSES = ["trial", "active", "suspended", "closed"].map((v) => ({ value: v, label: humanize(v) }));
const BACKOFFICE = process.env.NEXT_PUBLIC_BACKOFFICE_URL || "";

function Section({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
	return (
		<section className="space-y-3 rounded-xl border border-text-200 bg-surface p-4 sm:p-5">
			<div className="flex items-center justify-between gap-2"><h3 className="text-base font-semibold text-text-900">{title}</h3>{action}</div>
			{children}
		</section>
	);
}

/* ── Overview: tenant, owners, subscription ─────────────────────────── */
function OverviewTab({ t, id }: { t: Row; id: string }) {
	const toast = useAppToast();
	const qc = useQueryClient();
	const [name, setName] = useState(String(t.name ?? ""));
	const [status, setStatus] = useState(String(t.status ?? "active"));
	const [tz, setTz] = useState(String(t.default_timezone ?? ""));
	const [locale, setLocale] = useState(String(t.default_locale ?? ""));
	const [confirm, setConfirm] = useState(false);
	const [busy, setBusy] = useState(false);
	async function save() {
		setBusy(true);
		try {
			await api(`/platform/tenants/${id}`, { method: "PATCH", body: { version: t.version, name, status, default_timezone: tz || undefined, default_locale: locale || undefined } });
			await invalidateApi(qc, "/platform/tenants");
			toast.success("Tenant saved.");
		} catch (e) {
			// 409: someone else changed it. Never retry with a bumped version.
			toast.error(isApiError(e) && e.code === "VERSION_CONFLICT" ? "Someone else changed this tenant. Reload to see their changes." : describeError(e));
			throw e;
		} finally {
			setBusy(false);
		}
	}
	const dangerous = status !== t.status && (status === "suspended" || status === "closed");
	const owners: Row[] = t.owners ?? [];
	return (
		<div className="space-y-4">
			<Section title="Tenant">
				<Gate perm="console.status" fallback={<p className="text-sm text-text-500">You can view this tenant but not change it.</p>}>
					<div className="grid gap-4 sm:grid-cols-2">
						<Field label="Name"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
						<Field label="Status" helper="Suspend or close from the danger zone below."><Select value={status} onChange={(e) => setStatus(e.target.value)} options={STATUSES.filter((o) => o.value === "trial" || o.value === "active" || o.value === t.status)} /></Field>
						<Field label="Default timezone"><Input value={tz} onChange={(e) => setTz(e.target.value)} placeholder="Asia/Manila" /></Field>
						<Field label="Default locale"><Input value={locale} onChange={(e) => setLocale(e.target.value)} placeholder="en-PH" /></Field>
					</div>
					{dangerous && <Callout tone="danger">Suspending or closing signs everyone out of {String(t.name)} immediately.</Callout>}
					<Button loading={busy} onClick={() => (dangerous ? setConfirm(true) : void save().catch(() => undefined))}>Save changes</Button>
				</Gate>
			</Section>
			<Section title="Subscription">
				<p className="text-sm text-text-600">
					{String(t.plan_code ?? "No plan")}
					{t.subscription_status ? <> · <StatusBadge status={String(t.subscription_status).replace(/_/g, " ")} size="sm" /></> : null}
					{t.current_period_end ? ` · ends ${formatDate(String(t.current_period_end).slice(0, 10))}` : ""}
					{t.suspended_reason ? <> · suspended: {String(t.suspended_reason)}</> : null}
				</p>
				<p className="text-xs text-text-500">Change plan, record payments and set limits on the Subscription and Deal tabs.</p>
			</Section>
			<Section title="Owners">
				<Table caption="Owners" columns={[{ key: "n", header: "Name", cell: (o: Row) => o.display_name ?? o.name }, { key: "e", header: "Email", cell: (o: Row) => o.email }] as TableColumn<Row>[]} rows={owners} getRowKey={(o, i) => String(o.id ?? i)} empty={<p className="text-sm text-text-500">No owners listed.</p>} />
			</Section>
			<Gate perm="console.status">
				<section className="space-y-3 rounded-xl border border-red-300 bg-red-50/50 p-4 sm:p-5" aria-label="Danger zone">
					<h3 className="text-base font-semibold text-danger">Danger zone</h3>
					<p className="text-sm text-text-700">Suspending or closing signs everyone in {String(t.name)} out immediately. You will be asked to type the tenant&apos;s short name, and the action is written to the audit log.</p>
					<div className="flex flex-wrap gap-2">
						<Button variant="secondary" tone="destructive" disabled={t.status === "suspended" || t.status === "closed"} onClick={() => { setStatus("suspended"); setConfirm(true); }}>Suspend tenant</Button>
						<Button variant="secondary" tone="destructive" disabled={t.status === "closed"} onClick={() => { setStatus("closed"); setConfirm(true); }}>Close tenant</Button>
					</div>
				</section>
			</Gate>
			<ConfirmDialog open={confirm} onCancel={() => { setConfirm(false); setStatus(String(t.status ?? "active")); }} tone="danger" title={`${humanize(status)} ${t.name}?`} description="Everyone is signed out and can't use the tenant until it is made active again." notice="Type the tenant's short name to confirm." remarks={{ label: `Type “${t.slug}” to confirm`, placeholder: String(t.slug) }} confirmLabel={humanize(status)}
				onConfirm={async (typed) => { if (typed !== t.slug) { toast.error(`Type “${t.slug}” exactly.`); throw new Error("mismatch"); } await save(); setConfirm(false); }} />
		</div>
	);
}

/* ── Modules ────────────────────────────────────────────────────────── */
function ModulesTab({ t, id }: { t: Row; id: string }) {
	const toast = useAppToast();
	const qc = useQueryClient();
	const features: Row[] = t.features ?? [];
	const [draft, setDraft] = useState<Record<string, boolean>>({});
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string>();
	const on = (f: Row) => draft[String(f.code)] ?? Boolean(f.enabled);
	async function save() {
		setBusy(true);
		setError(undefined);
		try {
			await api(`/platform/tenants/${id}/features`, { method: "PUT", body: { modules: features.map((f) => ({ code: f.code, enabled: on(f) })) }, idempotencyKey: uuidv7() });
			await invalidateApi(qc, "/platform/tenants");
			setDraft({});
			toast.success("Modules saved.");
		} catch (e) {
			setError(describeError(e)); // dependency errors come back as 422 with a readable message
		} finally {
			setBusy(false);
		}
	}
	return (
		<Section title="Feature modules" action={<Gate perm="console.modules"><Button size="sm" loading={busy} disabled={Object.keys(draft).length === 0} onClick={save}>Save modules</Button></Gate>}>
			{error && <Callout tone="danger">{error}</Callout>}
			<ul className="divide-y divide-text-100">
				{features.map((f) => (
					<li key={String(f.code)} className="flex items-center justify-between gap-3 py-3">
						<div><p className="text-sm font-medium text-text-900">{humanize(String(f.name ?? f.code))}</p>{Array.isArray(f.depends_on) && f.depends_on.length > 0 && <p className="text-xs text-text-500">Needs {f.depends_on.join(", ")}</p>}</div>
						<Gate perm="console.modules" fallback={<StatusBadge status={on(f) ? "active" : "inactive"} size="sm" />}>
							<Checkbox aria-label={`${f.code} enabled`} checked={on(f)} disabled={f.is_core || f.code === "retail_core"} onCheckedChange={(c) => setDraft((d) => ({ ...d, [String(f.code)]: c }))} />
						</Gate>
					</li>
				))}
			</ul>
		</Section>
	);
}

/* ── Terminals & devices ────────────────────────────────────────────── */
function TerminalsTab({ id }: { id: string }) {
	const toast = useAppToast();
	const qc = useQueryClient();
	const path = `/platform/tenants/${id}/terminals`;
	const list = useApiList(path, { limit: 100 });
	const [pairing, setPairing] = useState<Row>();
	const [revoking, setRevoking] = useState<Row>();
	const cols: TableColumn<Row>[] = [
		{ key: "t", header: "Terminal", cell: (r) => <div><p className="font-medium">{r.code}</p><p className="text-xs text-text-500">{r.location_name ?? r.name}</p></div> },
		{ key: "s", header: "Status", cell: (r) => renderValue("status", r.status) },
		{ key: "d", header: "Device", cell: (r) => r.device_name ?? r.device?.name ?? <span className="text-text-400">None</span> },
		{ key: "l", header: "Last seen", cell: (r) => formatDateTime(r.last_seen_at ?? r.device?.last_seen_at) },
		{ key: "v", header: "App", cell: (r) => r.app_version ?? r.device?.app_version ?? "-" },
		{ key: "c", header: "Code", cell: (r) => (r.has_open_pairing_code ?? r.pairing_code_open ? <span className="text-xs font-medium text-amber-700">Code open</span> : "-") },
		{ key: "a", header: <span className="sr-only">Actions</span>, align: "right", cell: (r) => (
			<Gate perm="console.pair"><span className="inline-flex gap-1">
				<Button size="xs" variant="secondary" leftIcon={<Link2 />} onClick={() => setPairing(r)}>Pair</Button>
				{(r.device_id ?? r.device?.id) && <Button size="xs" variant="ghost" tone="destructive" leftIcon={<Unplug />} onClick={() => setRevoking(r)}>Revoke</Button>}
			</span></Gate>
		) },
	];
	return (
		<Section title="Terminals & devices">
			<Table caption="Terminals" columns={cols} rows={list.data?.items ?? []} loading={list.isLoading} getRowKey={(r, i) => String(r.id ?? i)} empty={<p className="text-sm text-text-500">No terminals yet.</p>} />
			{pairing && <PairingCodeDialog pairPath={`/platform/tenants/${id}/terminals/${pairing.id}/pairing-code`} label={`${pairing.code}`} onClose={() => setPairing(undefined)} onCreated={() => void invalidateApi(qc, path)} />}
			<ConfirmDialog open={!!revoking} onCancel={() => setRevoking(undefined)} tone="danger" title="Revoke this device?" description={`The till on ${revoking?.code} is signed out immediately.`} confirmLabel="Revoke"
				onConfirm={async () => { try { await api(`/platform/tenants/${id}/devices/${revoking!.device_id ?? revoking!.device?.id}/revoke`, { method: "POST", idempotencyKey: uuidv7() }); await invalidateApi(qc, path); toast.success("Device revoked."); setRevoking(undefined); } catch (e) { toast.error(describeError(e)); throw e; } }} />
		</Section>
	);
}

/* ── Support sessions ───────────────────────────────────────────────── */
function SupportTab({ id, slug }: { id: string; slug: string }) {
	const toast = useAppToast();
	const qc = useQueryClient();
	const [reason, setReason] = useState("");
	const [minutes, setMinutes] = useState("60");
	const [busy, setBusy] = useState(false);
	const key = useRef(uuidv7());
	const sessions = useApiList("/platform/support-sessions", { limit: 50 });
	const mine = (sessions.data?.items ?? []).filter((s) => String(s.tenant_id) === id);
	const pendingToken = useRef<{ access_token: string; minutes: number; expires_at?: string; admin?: string }>(undefined);

	// The Back Office tab asks for the token once it is ready; it goes by postMessage, never in a URL.
	useEffect(() => {
		const onMessage = (e: MessageEvent) => {
			const bo = BACKOFFICE ? new URL(BACKOFFICE).origin : window.location.origin;
			if (e.origin !== bo || e.data?.type !== "support:ready" || !pendingToken.current) return;
			(e.source as Window).postMessage({ type: "support:token", ...pendingToken.current }, bo);
			pendingToken.current = undefined;
		};
		window.addEventListener("message", onMessage);
		return () => window.removeEventListener("message", onMessage);
	}, []);

	async function open() {
		const m = Number(minutes);
		if (!reason.trim()) return toast.error("A reason is required.");
		if (!(m >= 5 && m <= 480)) return toast.error("Choose between 5 and 480 minutes.");
		setBusy(true);
		try {
			const r = await api<{ access_token: string | { token: string }; session?: { expires_at?: string; admin_email?: string } }>(`/platform/tenants/${id}/support-sessions`, { method: "POST", body: { reason: reason.trim(), minutes: m }, idempotencyKey: key.current });
			key.current = uuidv7();
			const at = r.data.access_token;
			pendingToken.current = { access_token: typeof at === "string" ? at : at.token, minutes: m, expires_at: r.data.session?.expires_at, admin: r.data.session?.admin_email };
			const w = window.open(`${BACKOFFICE}/support/handoff`, "_blank");
			if (!w) toast.warning("Allow pop-ups for this site to open the Back Office.");
			await invalidateApi(qc, "/platform/support-sessions");
			setReason("");
		} catch (e) {
			toast.error(describeError(e));
		} finally {
			setBusy(false);
		}
	}
	const cols: TableColumn<Row>[] = [
		{ key: "a", header: "Admin", cell: (s) => s.admin_email ?? s.admin_name ?? s.admin_user_id },
		{ key: "r", header: "Reason", cell: (s) => s.reason },
		{ key: "e", header: "Ends", cell: (s) => formatDateTime(s.expires_at) },
		{ key: "s", header: "Status", cell: (s) => renderValue("status", s.active ? "active" : "ended") },
		{ key: "x", header: <span className="sr-only">End</span>, align: "right", cell: (s) => s.active && (
			<Gate perm="console.support"><Button size="xs" variant="ghost" tone="destructive" onClick={async () => { try { await api(`/platform/support-sessions/${s.id}/end`, { method: "POST" }); await invalidateApi(qc, "/platform/support-sessions"); toast.success("Session ended."); } catch (e) { toast.error(describeError(e)); } }}>End</Button></Gate>
		) },
	];
	return (
		<div className="space-y-4">
			<Gate perm="console.support">
				<Section title="Open the Back Office as this tenant">
					<p className="text-sm text-text-500">Opens {slug}&apos;s Back Office in a new tab with all permissions at the tenant root. The tenant can see the session, and your actions are audited.</p>
					<div className="grid gap-4 sm:grid-cols-[1fr_10rem]">
						<Field label="Reason" required><Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Onboarding: add products and staff" /></Field>
						<Field label="Minutes" helper="5 to 480"><Input inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value.replace(/\D/g, ""))} /></Field>
					</div>
					<Button leftIcon={<LifeBuoy />} rightIcon={<ExternalLink />} loading={busy} onClick={open}>Open support session</Button>
				</Section>
			</Gate>
			<Section title="Sessions in this tenant"><Table caption="Support sessions" columns={cols} rows={mine} loading={sessions.isLoading} getRowKey={(s, i) => String(s.id ?? i)} empty={<p className="text-sm text-text-500">No sessions yet.</p>} /></Section>
		</div>
	);
}

/* ── Audit ──────────────────────────────────────────────────────────── */
function AuditTab({ id }: { id: string }) {
	const list = useApiList("/platform/audit", { tenant_id: id, limit: 30 });
	const [open, setOpen] = useState<string>();
	return (
		<Section title="Console audit for this tenant">
			<ul className="divide-y divide-text-100">
				{(list.data?.items ?? []).length === 0 && <li className="py-6 text-center text-sm text-text-500">{list.isLoading ? "Loading…" : "Nothing recorded."}</li>}
				{(list.data?.items ?? []).map((a) => (
					<li key={String(a.id)} className="py-2.5">
						<button type="button" className="flex w-full cursor-pointer items-center justify-between gap-3 text-left text-sm" aria-expanded={open === String(a.id)} onClick={() => setOpen(open === String(a.id) ? undefined : String(a.id))}>
							<span><span className="font-medium">{a.action}</span> <span className="text-text-500">by {a.admin_email ?? a.admin_user_id}</span></span>
							<span className="text-xs text-text-500">{formatDateTime(a.created_at)}</span>
						</button>
						{open === String(a.id) && <div className="mt-2 rounded-lg bg-text-50 p-3"><JsonDiff before={undefined} after={a.details} /></div>}
					</li>
				))}
			</ul>
		</Section>
	);
}

export function TenantDetail({ id }: { id: string }) {
	const search = useSearchParams();
	const t = useApiGet<Row>(`/platform/tenants/${id}`);
	const [tab, setTab] = useState(search.get("tab") ?? "overview");
	return (
		<AccessGuard perm="console.read">
			<div className="space-y-5">
				<Link href="/console/tenants" className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-fg hover:underline"><ArrowLeft className="size-4" /> All tenants</Link>
				{t.isError ? <Callout tone="danger">{describeError(t.error)}</Callout> : !t.data ? <p className="text-sm text-text-500">Loading…</p> : (
					<>
						<div className="flex flex-wrap items-center gap-3">
							<h2 className="text-2xl font-semibold tracking-tight text-text-900">{String(t.data.name)}</h2>
							<span className="font-mono text-sm text-text-500">{String(t.data.slug)}</span>
							<StatusBadge status={String(t.data.status)} />
						</div>
						<Tabs aria-label="Tenant sections" value={tab} onValueChange={setTab} items={[
							{ value: "overview", label: "Overview", content: <OverviewTab key={String(t.data.version)} t={t.data} id={id} /> },
							{ value: "subscription", label: "Subscription", content: <SubscriptionTab id={id} /> },
							{ value: "deal", label: "Deal", content: <DealTab id={id} /> },
							{ value: "usage", label: "Usage", content: <UsageTab id={id} /> },
							{ value: "modules", label: "Modules", content: <ModulesTab t={t.data} id={id} /> },
							{ value: "terminals", label: "Terminals & devices", content: <TerminalsTab id={id} /> },
							{ value: "settings", label: "Settings", content: <SettingsTab id={id} /> },
							{ value: "support", label: "Support sessions", content: <SupportTab id={id} slug={String(t.data.slug)} /> },
							{ value: "audit", label: "Audit", content: <AuditTab id={id} /> },
						]} />
					</>
				)}
			</div>
		</AccessGuard>
	);
}

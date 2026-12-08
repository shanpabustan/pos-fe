"use client";

import { Check, Minus, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { api, describeError } from "@/shared/api/client";
import { invalidateApi, useApiGet, useApiList } from "@/shared/api/hooks";
import { Gate, useSession } from "@/shared/auth/session";
import { humanize } from "@/shared/lib/format";
import { renderValue } from "@/shared/screens/cells";
import type { Row } from "@/shared/screens/types";
import { Button, IconButton } from "@/shared/ui/Button";
import { Callout } from "@/shared/ui/Callout";
import { DetailsCard, ReviewField } from "@/shared/ui/DetailsCard";
import { Dialog } from "@/shared/ui/Dialog";
import { Field } from "@/shared/ui/Field";
import { Input } from "@/shared/ui/Input";
import { Table, type TableColumn } from "@/shared/ui/Table";
import { Textarea } from "@/shared/ui/Textarea";
import { useAppToast } from "@/shared/ui/ToastContainer";
import { useQueryClient } from "@tanstack/react-query";

const Heading = ({ title, text }: { title: string; text?: string }) => (
	<div className="space-y-1">
		<h2 className="text-2xl font-semibold tracking-tight text-text-900">{title}</h2>
		{text && <p className="max-w-2xl text-sm text-text-500">{text}</p>}
	</div>
);

export function TenantProfile() {
	const t = useApiGet<Row>("/tenant");
	const simple = Object.entries(t.data ?? {}).filter(([, v]) => v !== null && typeof v !== "object");
	return (
		<div className="max-w-3xl space-y-5">
			<Heading title="Tenant profile" text="Your organisation as registered with the platform." />
			{t.isLoading ? <p className="text-sm text-text-500">Loading…</p> : t.isError ? <Callout tone="danger">{describeError(t.error)}</Callout> : (
				<DetailsCard title="Organisation" columns={2}>
					{simple.map(([k, v]) => <ReviewField key={k} label={humanize(k)} value={renderValue(k === "status" ? "status" : /_at$/.test(k) ? "datetime" : undefined, v)} />)}
				</DetailsCard>
			)}
		</div>
	);
}

export function FeatureModules() {
	const f = useApiGet<Row[] | { modules: Row[] }>("/tenant/features");
	const list: Row[] = Array.isArray(f.data) ? f.data : (f.data?.modules ?? []);
	const cols: TableColumn<Row>[] = [
		{ key: "m", header: "Module", cell: (r) => <span className="font-medium">{humanize(String(r.module_code ?? r.module ?? r.key ?? r.code ?? r.name))}</span> },
		{ key: "d", header: "What it adds", cell: (r) => r.description ?? "–" },
		{ key: "e", header: "Enabled", align: "center", cell: (r) => (r.enabled ?? r.is_enabled ?? r.active ? <Check className="mx-auto size-4 text-brand-fg" aria-label="Enabled" /> : <Minus className="mx-auto size-4 text-text-400" aria-label="Disabled" />) },
	];
	return (
		<div className="max-w-3xl space-y-5">
			<Heading title="Feature modules" text="Modules switched on for your organisation. Menus and screens for disabled modules are hidden. Contact your administrator to change them." />
			<section className="rounded-xl border border-text-200 bg-surface p-3">
				<Table caption="Feature modules" columns={cols} rows={list} loading={f.isLoading} getRowKey={(r, i) => String(r.module_code ?? r.module ?? r.key ?? i)} />
			</section>
		</div>
	);
}

const KNOWN: { key: string; label: string; help: string }[] = [
	{ key: "pos.offline_max_hours", label: "Maximum offline hours", help: "How long a POS may sell offline before new sales are blocked." },
	{ key: "pos.offline_pin_login", label: "Offline PIN sign-in", help: "true lets cashiers sign in with a PIN when the till is offline. false stops PIN hashes being sent to tills." },
	{ key: "catalog.ranged_by_default", label: "Every product carried everywhere", help: "true: all products are sold at every site unless de-ranged. false: a site sells only what is ranged on it or a parent." },
];

export function SettingsKeys() {
	const toast = useAppToast();
	const qc = useQueryClient();
	const { can } = useSession();
	const settings = useApiList("/tenant/settings", { limit: 200 });
	const [edit, setEdit] = useState<{ key: string; value: string; isNew: boolean }>();
	const [busy, setBusy] = useState(false);
	const rows: Row[] = settings.data?.items ?? [];
	const byKey = new Map(rows.map((r) => [String(r.key), r]));
	const all = [...KNOWN.map((k) => k.key), ...rows.map((r) => String(r.key)).filter((k) => !KNOWN.some((x) => x.key === k))];
	const canWrite = can("org.manage");

	async function save() {
		if (!edit) return;
		let value: unknown;
		try {
			value = JSON.parse(edit.value);
		} catch {
			return toast.error("The value must be valid JSON, e.g. 48, true or \"text\".");
		}
		setBusy(true);
		try {
			await api(`/tenant/settings/${encodeURIComponent(edit.key)}`, { method: "PUT", body: { value } });
			await invalidateApi(qc, "/tenant/settings");
			toast.success("Setting saved.");
			setEdit(undefined);
		} catch (e) {
			toast.error(describeError(e));
		} finally {
			setBusy(false);
		}
	}
	async function reset(key: string) {
		try {
			await api(`/tenant/settings/${encodeURIComponent(key)}`, { method: "DELETE" });
			await invalidateApi(qc, "/tenant/settings");
			toast.success("Reset to default.");
		} catch (e) {
			toast.error(describeError(e));
		}
	}

	const cols: TableColumn<Row>[] = [
		{ key: "k", header: "Setting", cell: (r) => <div><p className="font-medium text-text-900">{KNOWN.find((k) => k.key === r.key)?.label ?? r.key}</p><p className="font-mono text-xs text-text-500">{r.key}</p>{KNOWN.find((k) => k.key === r.key)?.help && <p className="text-xs text-text-500">{KNOWN.find((k) => k.key === r.key)?.help}</p>}</div> },
		{ key: "v", header: "Value", cell: (r) => (r.value === undefined ? <span className="text-text-400">Default</span> : <code className="text-xs">{JSON.stringify(r.value)}</code>) },
		{ key: "a", header: <span className="sr-only">Actions</span>, align: "right", cell: (r) => <Gate perm="org.manage"><span className="inline-flex gap-1"><IconButton variant="ghost" size="sm" icon={<Pencil />} aria-label={`Edit ${r.key}`} onClick={() => setEdit({ key: String(r.key), value: r.value === undefined ? "" : JSON.stringify(r.value), isNew: false })} />{r.value !== undefined && <IconButton variant="ghost" tone="destructive" size="sm" icon={<Trash2 />} aria-label={`Reset ${r.key}`} onClick={() => reset(String(r.key))} />}</span></Gate> },
	];
	return (
		<div className="max-w-4xl space-y-5">
			<Heading title="Settings" text="Key/value settings for your organisation. Values are JSON." />
			<section className="space-y-3 rounded-xl border border-text-200 bg-surface p-3">
				<Table caption="Settings" columns={cols} rows={all.map((k) => byKey.get(k) ?? { key: k })} loading={settings.isLoading} getRowKey={(r) => String(r.key)} />
				{canWrite && <Button variant="neutral" size="sm" onClick={() => setEdit({ key: "", value: "", isNew: true })}>Add a setting</Button>}
			</section>
			<Dialog open={!!edit} onClose={() => setEdit(undefined)} size="sm" title={edit?.isNew ? "Add a setting" : "Edit setting"}
				footer={<><Button variant="neutral" onClick={() => setEdit(undefined)}>Cancel</Button><Button onClick={save} loading={busy} disabled={!edit?.key}>Save</Button></>}>
				{edit && <div className="flex flex-col gap-4">
					<Field label="Key"><Input value={edit.key} disabled={!edit.isNew} onChange={(e) => setEdit({ ...edit, key: e.target.value })} placeholder="e.g. pos.offline_max_hours" /></Field>
					<Field label="Value (JSON)" helper="Numbers and true/false need no quotes; text does."><Textarea rows={3} value={edit.value} onChange={(e) => setEdit({ ...edit, value: e.target.value })} className="font-mono text-xs" /></Field>
				</div>}
			</Dialog>
		</div>
	);
}

"use client";

import { Download, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { api, describeError } from "@/shared/api/client";
import { invalidateApi, useApiGet, useApiList } from "@/shared/api/hooks";
import { AccessGuard } from "@/shared/auth/session";
import { downloadText, formatDateTime, toCsv } from "@/shared/lib/format";
import { uuidv7 } from "@/shared/lib/uuid";
import type { Row } from "@/shared/screens/types";
import { Button } from "@/shared/ui/Button";
import { Callout } from "@/shared/ui/Callout";
import { Field } from "@/shared/ui/Field";
import { Input } from "@/shared/ui/Input";
import { SlideDrawer } from "@/shared/ui/SlideDrawer";
import { Select } from "@/shared/ui/Select";
import { StatusBadge } from "@/shared/ui/StatusBadge";
import { Table, type TableColumn } from "@/shared/ui/Table";
import { useAppToast } from "@/shared/ui/ToastContainer";
import { useQueryClient } from "@tanstack/react-query";

const TYPES = [
	{ value: "products", label: "Products" },
	{ value: "prices", label: "Prices" },
	{ value: "opening_stock", label: "Opening stock" },
];

const isRunning = (s: unknown) => ["queued", "pending", "running", "processing"].includes(String(s));

function JobDrawer({ id, onClose }: { id: string; onClose: () => void }) {
	// Poll every 2 s while the job is running.
	const [running, setRunning] = useState(true);
	const job = useApiGet<Row>(`/integration/imports/${id}`, undefined, { refetchInterval: running ? 2000 : undefined });
	const j = job.data;
	if (j && running && !isRunning(j.status)) setRunning(false);
	const errors: Row[] = (j?.errors as Row[]) ?? (j?.row_errors as Row[]) ?? [];
	const total = Number(j?.total_rows ?? 0);
	const done = Number(j?.processed_rows ?? j?.processed ?? 0);
	const pct = total ? Math.min(100, Math.round((done / total) * 100)) : j && !isRunning(j.status) ? 100 : 0;
	const cols: TableColumn<Row>[] = [
		{ key: "row", header: "Row", cell: (e) => e.row ?? e.line ?? "–" },
		{ key: "field", header: "Field", cell: (e) => e.field ?? "–" },
		{ key: "message", header: "Problem", cell: (e) => e.message ?? e.error },
	];
	return (
		<SlideDrawer open onClose={onClose} size="lg" title={`Import ${String(j?.type ?? "").replace("_", " ")}`} description={j?.created_at ? formatDateTime(String(j.created_at)) : undefined}>
			{!j ? <p className="p-6 text-center text-sm text-text-500">Loading…</p> : (
				<div className="space-y-4">
					<div className="flex items-center gap-3"><StatusBadge status={String(j.status)} /><span className="text-sm text-text-500">{done} of {total || "?"} rows</span></div>
					<div className="h-2 overflow-hidden rounded-full bg-text-100" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Import progress"><div className="h-full rounded-full bg-brand transition-all" style={{ width: `${pct}%` }} /></div>
					{errors.length > 0 ? (
						<>
							<div className="flex items-center justify-between"><h3 className="text-sm font-semibold text-text-900">{errors.length} row {errors.length === 1 ? "error" : "errors"}</h3>
								<Button size="sm" variant="secondary" leftIcon={<Download />} onClick={() => downloadText(`import-${id}-errors.csv`, toCsv([["row", "field", "problem"], ...errors.map((e) => [e.row ?? e.line, e.field, e.message ?? e.error])]))}>Download errors</Button></div>
							<Table caption="Row errors" columns={cols} rows={errors} getRowKey={(_, i) => i} />
						</>
					) : !isRunning(j.status) ? <Callout tone="success">No row errors.</Callout> : null}
				</div>
			)}
		</SlideDrawer>
	);
}

export function Imports() {
	const toast = useAppToast();
	const qc = useQueryClient();
	const jobs = useApiList("/integration/imports", { limit: 25 }, { refetchInterval: 5000 });
	const [type, setType] = useState("products");
	const [file, setFile] = useState<File>();
	const [busy, setBusy] = useState(false);
	const [open, setOpen] = useState<string>();
	const key = useRef(uuidv7());
	const cols: TableColumn<Row>[] = [
		{ key: "type", header: "Type", cell: (r) => String(r.type).replace("_", " ") },
		{ key: "status", header: "Status", cell: (r) => <StatusBadge status={String(r.status)} size="sm" /> },
		{ key: "rows", header: "Rows", align: "right", cell: (r) => r.total_rows ?? "–" },
		{ key: "at", header: "Uploaded", cell: (r) => formatDateTime(String(r.created_at ?? "")) },
	];

	async function upload() {
		if (!file) return toast.error("Choose a CSV file first.");
		const fd = new FormData();
		fd.set("type", type);
		fd.set("file", file);
		setBusy(true);
		try {
			const r = await api<Row>("/integration/imports", { method: "POST", formData: fd, idempotencyKey: key.current });
			key.current = uuidv7();
			setFile(undefined);
			await invalidateApi(qc, "/integration/imports");
			toast.success("Upload received. Processing…");
			if (r.data?.id) setOpen(String(r.data.id));
		} catch (e) {
			toast.error(describeError(e));
		} finally {
			setBusy(false);
		}
	}

	return (
		<AccessGuard perm="integration.manage">
			<div className="space-y-5">
				<div className="space-y-1">
					<h2 className="text-2xl font-semibold tracking-tight text-text-900">Imports</h2>
					<p className="max-w-2xl text-sm text-text-500">Upload a CSV to add products, prices or opening stock in bulk. Start from the sample files in <code>docs/postman/samples</code> in the backend repository.</p>
				</div>
				<section className="grid gap-4 rounded-xl border border-text-200 bg-surface p-5 sm:grid-cols-[14rem_1fr_auto] sm:items-end">
					<Field label="What are you importing?"><Select value={type} onChange={(e) => setType(e.target.value)} options={TYPES} /></Field>
					<Field label="CSV file"><Input type="file" accept=".csv,text/csv" onChange={(e) => setFile(e.target.files?.[0])} /></Field>
					<Button leftIcon={<Upload />} onClick={upload} loading={busy}>Upload</Button>
				</section>
				<section className="space-y-3 rounded-xl border border-text-200 bg-surface p-4">
					<h3 className="text-base font-semibold text-text-900">Recent imports</h3>
					<Table caption="Imports" columns={cols} rows={jobs.data?.items ?? []} loading={jobs.isLoading} getRowKey={(r, i) => String(r.id ?? i)} onRowClick={(r) => setOpen(String(r.id))} empty={<p className="text-sm text-text-500">No imports yet.</p>} />
				</section>
			</div>
			{open && <JobDrawer id={open} onClose={() => setOpen(undefined)} />}
		</AccessGuard>
	);
}

// shared/screens/ResourceScreen.tsx — a complete list screen from a ResourceConfig:
// search + filters kept in the URL, has_more paging, table, CSV export of the
// current view, create/edit drawer, detail drawer with permission-gated row
// actions (each sent with an Idempotency-Key), and the shared document page
// for draft → posted → reversed documents (Frontend-Build.md §5.3–5.4).
"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Download, Pencil, Plus, RefreshCw, X } from "lucide-react";
import { useCallback, useMemo, useRef, useState } from "react";
import { api, describeError } from "@/shared/api/client";
import { invalidateApi, useApiList } from "@/shared/api/hooks";
import { useScope } from "@/shared/auth/scope";
import { AccessGuard, useSession } from "@/shared/auth/session";
import { downloadText, formatDateTime, humanize, toCsv, todayISO } from "@/shared/lib/format";
import { uuidv7 } from "@/shared/lib/uuid";
import { Button } from "@/shared/ui/Button";
import { Callout } from "@/shared/ui/Callout";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { DetailsCard, ReviewField } from "@/shared/ui/DetailsCard";
import { Dialog } from "@/shared/ui/Dialog";
import { EmptyState } from "@/shared/ui/EmptyState";
import { Field } from "@/shared/ui/Field";
import { Input } from "@/shared/ui/Input";
import { SearchInput } from "@/shared/ui/SearchInput";
import { SecretRevealModal } from "@/shared/ui/SecretRevealModal";
import { Select } from "@/shared/ui/Select";
import { SimplePager } from "@/shared/ui/SimplePager";
import { SlideDrawer } from "@/shared/ui/SlideDrawer";
import { StatusBadge } from "@/shared/ui/StatusBadge";
import { Table, type TableColumn } from "@/shared/ui/Table";
import { useAppToast } from "@/shared/ui/ToastContainer";
import { csvValue, renderCell, renderValue } from "./cells";
import { FormField, buildBody, initialValues, useLookupOptions, validate, type Values } from "./form";
import { RecordForm } from "./RecordForm";
import type { Column, FilterDef, ResourceConfig, Row, RowAction, SecretReveal } from "./types";

const LIMIT = 50;

function FilterControl({ def, value, onChange }: { def: FilterDef; value: string; onChange: (v: string) => void }) {
	const { options } = useLookupOptions(def.lookup);
	if (def.type === "date")
		return (
			<Field label={def.label}>
				<Input type="date" className="h-9" value={value} onChange={(e) => onChange(e.target.value)} />
			</Field>
		);
	if (def.type === "text")
		return (
			<Field label={def.label}>
				<Input className="h-9" value={value} onChange={(e) => onChange(e.target.value)} />
			</Field>
		);
	if (def.type === "checkbox")
		return (
			<Field label={def.label}>
				<Select value={value} onChange={(e) => onChange(e.target.value)} placeholder="Any" options={[{ value: "true", label: "Yes" }]} />
			</Field>
		);
	return (
		<Field label={def.label}>
			<Select value={value} onChange={(e) => onChange(e.target.value)} placeholder="All" options={def.options ?? options} />
		</Field>
	);
}

function RecordFields({ row }: { row: Row }) {
	const entries = Object.entries(row).filter(([, v]) => v !== null && v !== undefined && v !== "");
	const simple = entries.filter(([, v]) => typeof v !== "object");
	const nested = entries.filter(([, v]) => typeof v === "object");
	const kindOf = (k: string): Column["kind"] =>
		/(_at|_time)$/.test(k) ? "datetime" : /date$/.test(k) ? "date" : k === "status" ? "status" : /(^|_)id$/.test(k) || k === "id" ? "mono" : /(amount|total|price|cost|float|cash|balance)/.test(k) ? "money" : undefined;
	return (
		<div className="space-y-4">
			<DetailsCard title="Details" columns={2}>
				{simple.map(([k, v]) => (
					<ReviewField key={k} label={humanize(k)} value={renderValue(kindOf(k), v, row)} />
				))}
			</DetailsCard>
			{nested.map(([k, v]) => (
				<section key={k} className="rounded-xl border border-text-200 p-4">
					<h3 className="mb-2 text-sm font-semibold text-text-900">{humanize(k)}</h3>
					<pre className="max-h-64 overflow-auto rounded-lg bg-text-50 p-3 text-xs text-text-700">{JSON.stringify(v, null, 2)}</pre>
				</section>
			))}
		</div>
	);
}

function ActionInputsDialog({ action, row, onCancel, onRun }: { action: RowAction; row: Row; onCancel: () => void; onRun: (input: Row) => Promise<void> }) {
	const fields = action.inputs!;
	const [values, setValues] = useState<Values>(() => initialValues(fields));
	const [errors, setErrors] = useState<Record<string, string>>({});
	const [busy, setBusy] = useState(false);
	void row;
	async function go(e: React.FormEvent) {
		e.preventDefault();
		const errs = validate(fields, values);
		setErrors(errs);
		if (Object.keys(errs).length) return;
		setBusy(true);
		try {
			await onRun({ ...buildBody(fields, values), remarks: String(values.reason ?? values.remarks ?? "") });
		} catch {
			/* toast already shown; keep the dialog open to retry */
		} finally {
			setBusy(false);
		}
	}
	return (
		<Dialog
			open
			size="sm"
			onClose={busy ? undefined : onCancel}
			title={action.confirm?.title ?? action.label}
			description={action.confirm?.description}
			footer={
				<>
					<Button variant="neutral" onClick={onCancel} disabled={busy}>
						Cancel
					</Button>
					<Button type="submit" form="action-inputs" loading={busy} tone={action.destructive ? "destructive" : "default"}>
						{action.label}
					</Button>
				</>
			}
		>
			<form id="action-inputs" noValidate onSubmit={go} className="flex flex-col gap-4">
				{fields.map((f) => (
					<FormField key={f.name} def={f} value={values[f.name]} error={errors[f.name]} onChange={(v) => setValues((s) => ({ ...s, [f.name]: v }))} />
				))}
			</form>
		</Dialog>
	);
}

/** The shared document page: header, lines grid, status-aware action bar. */
function DocumentPage({ config, row }: { config: ResourceConfig; row: Row }) {
	const doc = config.document!;
	const lines: Row[] = row[doc.linesKey ?? "lines"] ?? [];
	const status = String(row[doc.statusKey ?? "status"] ?? "");
	const columns: TableColumn<Row>[] = doc.lineColumns.map((c) => ({ key: c.key, header: c.header, align: c.align ?? (c.kind === "money" || c.kind === "qty" ? "right" : "left"), cell: (r) => renderCell(c, r) }));
	return (
		<div className="space-y-4">
			<div className="flex flex-wrap items-center gap-3 rounded-xl border border-text-200 bg-text-50 p-4">
				<div className="min-w-0 flex-1">
					<p className="text-xs uppercase tracking-wide text-text-500">{config.title}</p>
					<p className="truncate text-lg font-semibold text-text-900">{String(row[doc.docNoKey ?? "doc_no"] ?? row.id)}</p>
				</div>
				{status && <StatusBadge status={status.replace(/_/g, " ")} />}
			</div>
			{status === "draft" && doc.postSummary && <Callout tone="warning">{doc.postSummary(row)} Posting is irreversible; the only undo is Reverse.</Callout>}
			<DetailsCard title="Document" columns={2}>
				{["location_id", "from_location_id", "to_location_id", "supplier_id", "reason_code", "created_at", "posted_at", "business_date", "notes"]
					.filter((k) => row[k])
					.map((k) => (
						<ReviewField key={k} label={humanize(k)} value={/_at$/.test(k) ? formatDateTime(String(row[k])) : String(row[k])} />
					))}
			</DetailsCard>
			<section aria-label="Lines" className="rounded-xl border border-text-200 p-2">
				<Table caption="Document lines" columns={columns} rows={lines} getRowKey={(r, i) => String(r.id ?? i)} empty={<p className="text-sm text-text-500">No lines.</p>} />
			</section>
		</div>
	);
}

export function ResourceScreen({ config }: { config: ResourceConfig }) {
	const router = useRouter();
	const pathname = usePathname();
	const search = useSearchParams();
	const qc = useQueryClient();
	const toast = useAppToast();
	const { allowed, hasModule } = useSession();
	const scopeLocation = useScope((s) => s.locationId);

	const [selected, setSelected] = useState<Row>();
	const [form, setForm] = useState<{ mode: "create" | "edit"; row?: Row }>();
	const [pending, setPending] = useState<{ action: RowAction; row: Row }>();
	const [secret, setSecret] = useState<SecretReveal>();
	const actionKey = useRef(uuidv7());

	const idKey = config.idKey ?? "id";
	const searchKey = config.search === undefined ? "q" : config.search;
	const page = Math.max(1, Number(search.get("page") ?? 1));
	const filterValues = useMemo(() => Object.fromEntries((config.filters ?? []).map((f) => [f.key, search.get(f.key) ?? ""])), [config.filters, search]);
	const q = searchKey ? (search.get(searchKey) ?? "") : "";

	const setParam = useCallback(
		(patch: Record<string, string | undefined>) => {
			const p = new URLSearchParams(search.toString());
			for (const [k, v] of Object.entries(patch)) {
				if (v) p.set(k, v);
				else p.delete(k);
			}
			if (!("page" in patch)) p.delete("page");
			const qs = p.toString();
			router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
		},
		[router, pathname, search],
	);

	const params = {
		...config.defaultParams,
		...(config.scopeParam && scopeLocation ? { [config.scopeParam]: scopeLocation } : {}),
		...(searchKey && q ? { [searchKey]: q } : {}),
		...filterValues,
		page,
		limit: LIMIT,
	};
	const list = useApiList(config.path, params, { refetchInterval: config.refetchInterval });
	const rows = list.data?.items ?? [];
	const hasMore = list.data?.meta?.has_more ?? false;

	const columns: TableColumn<Row>[] = config.columns
		.filter((c) => !c.module || hasModule(c.module))
		.map((c) => ({ key: c.key, header: c.header, align: c.align ?? (c.kind === "money" || c.kind === "qty" ? "right" : "left"), cell: (r) => renderCell(c, r) }));

	const canCreate = config.create && allowed(config.create.guard);
	const canEdit = config.edit && allowed(config.edit.guard);
	const visibleActions = (row: Row) => (config.locked?.(row) ? [] : config.actions ?? []).filter((a) => (!a.guard || allowed(a.guard)) && (!a.when || a.when(row)));

	function exportCsv() {
		const cols = config.columns;
		downloadText(`${config.title.toLowerCase().replace(/\W+/g, "-")}-${todayISO()}.csv`, toCsv([cols.map((c) => c.header), ...rows.map((r) => cols.map((c) => csvValue(c, r)))]));
	}

	async function runAction(action: RowAction, row: Row, input: Row = {}) {
		const expected = action.confirm?.typeToConfirm?.(row);
		if (expected !== undefined && String(input.remarks ?? "").trim() !== expected) {
			toast.error(`Type “${expected}” exactly to confirm.`);
			throw new Error("confirmation mismatch");
		}
		try {
			const r = await api<Row>(action.path(row), {
				method: action.method ?? "POST",
				body: action.body ? action.body(row, input) : input.remarks ? { reason: input.remarks } : undefined,
				idempotencyKey: actionKey.current,
			});
			actionKey.current = uuidv7();
			await invalidateApi(qc, config.path);
			toast.success(action.success ?? `${action.label} done.`);
			const s = config.actionSecret?.(action.label, r.data ?? {});
			if (s) setSecret(s);
			setSelected(undefined);
			setPending(undefined);
		} catch (e) {
			toast.error(describeError(e));
			throw e;
		}
	}

	const actionTyped = pending?.action.confirm?.typeToConfirm?.(pending.row);

	// One removable chip per active filter and search term.
	const chips = [
		...(searchKey && q ? [{ key: searchKey, label: `Search: ${q}` }] : []),
		...(config.filters ?? []).filter((f) => filterValues[f.key]).map((f) => ({ key: f.key, label: `${f.label}: ${f.options?.find((o) => o.value === filterValues[f.key])?.label ?? (filterValues[f.key] === "true" ? "Yes" : filterValues[f.key])}` })),
	];

	const activeFilters = Object.values(filterValues).some(Boolean) || q;
	const empty = (
		<EmptyState
			title={activeFilters ? "Nothing matches these filters" : (config.emptyTitle ?? `No ${config.title.toLowerCase()} yet`)}
			description={activeFilters ? "Try clearing the search or filters." : config.emptyHint}
			action={
				activeFilters ? (
					<Button size="sm" variant="neutral" onClick={() => router.replace(pathname)}>
						Clear filters
					</Button>
				) : canCreate ? (
					<Button size="sm" leftIcon={<Plus />} onClick={() => setForm({ mode: "create" })}>
						{config.create!.label}
					</Button>
				) : undefined
			}
		/>
	);

	return (
		<AccessGuard {...config.guard}>
			<div className="space-y-5">
				<div className="flex flex-wrap items-end justify-between gap-3">
					<div className="min-w-0 space-y-1">
						<h2 className="text-2xl font-semibold tracking-tight text-text-900">{config.title}</h2>
						{config.description && <p className="max-w-2xl text-sm text-text-500">{config.description}</p>}
					</div>
					<div className="flex flex-wrap items-center gap-2">
						{config.toolbar}
						<Button variant="neutral" leftIcon={<RefreshCw />} onClick={() => list.refetch()} loading={list.isFetching && !list.isLoading}>
							Refresh
						</Button>
						<Button variant="neutral" leftIcon={<Download />} onClick={exportCsv} disabled={rows.length === 0}>
							Export CSV
						</Button>
						{canCreate && (
							<Button leftIcon={<Plus />} onClick={() => setForm({ mode: "create" })}>
								{config.create!.label}
							</Button>
						)}
					</div>
				</div>

				<section aria-label={`${config.title} list`} className="space-y-4 rounded-xl border border-text-200 bg-surface p-4 sm:p-5">
					{(searchKey || (config.filters?.length ?? 0) > 0) && (
						<div className="flex flex-wrap items-end gap-3">
							{searchKey && (
								<SearchInput className="h-9 w-full sm:w-72" placeholder={`Search ${config.title.toLowerCase()}`} aria-label="Search" value={q} onValueChange={(v) => setParam({ [searchKey]: v || undefined })} />
							)}
							{config.filters?.map((f) => (
								<div key={f.key} className="min-w-36">
									<FilterControl def={f} value={filterValues[f.key]} onChange={(v) => setParam({ [f.key]: v || undefined })} />
								</div>
							))}
						</div>
					)}

					{chips.length > 0 && (
						<div className="flex flex-wrap items-center gap-2" aria-label="Active filters">
							{chips.map((c) => (
								<span key={c.key} className="inline-flex items-center gap-1 rounded-full bg-brand-subtle py-1 pl-3 pr-1 text-xs font-medium text-brand-fg">
									{c.label}
									<button type="button" aria-label={`Remove filter ${c.label}`} onClick={() => setParam({ [c.key]: undefined })} className="flex size-5 cursor-pointer items-center justify-center rounded-full hover:bg-brand/15 focus-visible:outline-2 focus-visible:outline-brand"><X className="size-3" aria-hidden /></button>
								</span>
							))}
							<button type="button" onClick={() => router.replace(pathname)} className="cursor-pointer text-xs font-medium text-text-500 underline hover:text-text-800">Clear all</button>
						</div>
					)}

					{list.isError ? (
						<Callout tone="danger">
							{describeError(list.error)}{" "}
							<button type="button" className="font-semibold underline" onClick={() => list.refetch()}>
								Try again
							</button>
						</Callout>
					) : (
						<Table
							caption={config.title}
							columns={columns}
							rows={rows}
							loading={list.isLoading}
							stickyHeader
							getRowKey={(r, i) => String(r[idKey] ?? i)}
							onRowClick={config.href ? (r) => router.push(config.href!(r)) : setSelected}
							selectedRowKey={selected ? String(selected[idKey]) : undefined}
							empty={empty}
						/>
					)}

					{!list.isLoading && <SimplePager page={page} hasMore={hasMore} count={rows.length} loading={list.isFetching} onPageChange={(p) => setParam({ page: p > 1 ? String(p) : undefined })} />}
				</section>
			</div>

			<SlideDrawer
				open={!!selected}
				onClose={() => setSelected(undefined)}
				size={config.document ? "lg" : "md"}
				title={selected ? (config.rowLabel?.(selected) ?? String(selected.name ?? selected.doc_no ?? selected.code ?? selected[idKey])) : undefined}
				description={config.title}
				footer={
					selected && (
						<>
							{visibleActions(selected).map((a) => (
								<Button key={a.label} variant={a.primary ? "primary" : "secondary"} tone={a.destructive ? "destructive" : "default"} onClick={() => setPending({ action: a, row: selected })}>
									{a.label}
								</Button>
							))}
							{canEdit && !config.locked?.(selected) && (!config.document || String(selected.status) === "draft") && (
								<Button variant="neutral" leftIcon={<Pencil />} onClick={() => { setForm({ mode: "edit", row: selected }); setSelected(undefined); }}>
									Edit
								</Button>
							)}
						</>
					)
				}
			>
				{selected && (
					<div className="space-y-4">
						{config.document ? <DocumentPage config={config} row={selected} /> : <RecordFields row={selected} />}
						{config.detail?.(selected)}
					</div>
				)}
			</SlideDrawer>

			{form && (
				<RecordForm
					key={form.row ? String(form.row[idKey]) + String(form.row.version ?? "") : "new"}
					config={config}
					mode={form.mode}
					row={form.row}
					onClose={() => setForm(undefined)}
					onSaved={(res, mode) => {
						setForm(undefined);
						const s = mode === "create" ? config.create?.secret?.(res) : undefined;
						if (s) setSecret(s);
					}}
					onReload={(latest) => setForm({ mode: "edit", row: latest })}
				/>
			)}

			{pending?.action.inputs && (
				<ActionInputsDialog
					action={pending.action}
					row={pending.row}
					onCancel={() => setPending(undefined)}
					onRun={(input) => runAction(pending.action, pending.row, input)}
				/>
			)}

			{pending && !pending.action.inputs && (
				<ConfirmDialog
					open
					onCancel={() => setPending(undefined)}
					onConfirm={(remarks) => runAction(pending.action, pending.row, { remarks })}
					tone={pending.action.destructive ? "danger" : "warning"}
					title={pending.action.confirm?.title ?? `${pending.action.label}?`}
					description={pending.action.confirm?.description ?? (config.document?.postSummary ? config.document.postSummary(pending.row) : undefined)}
					notice={pending.action.confirm?.notice}
					remarks={actionTyped !== undefined ? { label: `Type “${actionTyped}” to confirm`, placeholder: actionTyped } : pending.action.confirm?.remarks}
					confirmLabel={pending.action.label}
					destructive={pending.action.destructive}
				/>
			)}

			{secret && <SecretRevealModal open title={secret.title} label={secret.label} value={secret.value} note={secret.note} onDone={() => setSecret(undefined)} />}
		</AccessGuard>
	);
}

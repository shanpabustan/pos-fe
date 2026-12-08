// shared/screens/RecordForm.tsx — create / edit drawer for a ResourceConfig.
// Handles: client validation, server field errors, Idempotency-Key on create,
// `version` + 409 VERSION_CONFLICT on edit, and document lines (§5.3).
"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { api, describeError, isApiError } from "@/shared/api/client";
import { invalidateApi } from "@/shared/api/hooks";
import { useSession } from "@/shared/auth/session";
import { uuidv7 } from "@/shared/lib/uuid";
import { Button, IconButton } from "@/shared/ui/Button";
import { Callout } from "@/shared/ui/Callout";
import { Checkbox } from "@/shared/ui/Checkbox";
import { ConflictDialog } from "@/shared/ui/ConflictDialog";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { SlideDrawer } from "@/shared/ui/SlideDrawer";
import { useAppToast } from "@/shared/ui/ToastContainer";
import { FormField, buildBody, initialValues, validate, visibleFields, type Values } from "./form";
import type { ResourceConfig, Row } from "./types";

type Line = { key: string; values: Values; labels: Record<string, string> };

export function RecordForm({
	config,
	mode,
	row,
	onClose,
	onSaved,
	onReload,
}: {
	config: ResourceConfig;
	mode: "create" | "edit";
	row?: Row;
	onClose: () => void;
	onSaved: (response: Row, mode: "create" | "edit") => void;
	/** After a 409: reopen the form on the latest record so the user re-applies their edits. */
	onReload: (latest: Row) => void;
}) {
	const toast = useAppToast();
	const qc = useQueryClient();
	const { hasModule } = useSession();
	const spec = mode === "create" ? config.create! : config.edit!;
	const fields = visibleFields(spec.fields, mode, hasModule);
	const doc = mode === "create" ? config.document : undefined;
	const lineFields = doc ? visibleFields(doc.lineFields, "create", hasModule) : [];

	const idemKey = useRef(uuidv7());
	const [values, setValues] = useState<Values>(() => initialValues(fields, row));
	const [lines, setLines] = useState<Line[]>(() => (doc ? [newLine()] : []));
	const [postNow, setPostNow] = useState(false);
	const [errors, setErrors] = useState<Record<string, string>>({});
	const [formError, setFormError] = useState<string>();
	const [busy, setBusy] = useState(false);
	const [conflict, setConflict] = useState<{ mine: Row; latest: Row | null }>();
	const [confirm, setConfirm] = useState<{ body: Row; message: string }>();

	function newLine(): Line {
		return { key: uuidv7(), values: initialValues(doc?.lineFields ?? []), labels: {} };
	}

	async function submit(e: FormEvent) {
		e.preventDefault();
		setFormError(undefined);
		const errs = validate(fields, values);
		if (doc) {
			if (lines.length === 0) setFormError("Add at least one line.");
			lines.forEach((l, i) => Object.assign(errs, validate(lineFields, l.values, `lines[${i}].`)));
			if (lines.length === 0) {
				setErrors(errs);
				return;
			}
		}
		setErrors(errs);
		if (Object.keys(errs).length) return focusFirst();

		let body: Row = buildBody(fields, values);
		if (doc) {
			body.lines = lines.map((l) => buildBody(lineFields, l.values));
			if (doc.postOnCreate && postNow) body.post = true;
		}
		if (mode === "create") body = config.create!.build ? config.create!.build(body) : body;
		else body = config.edit!.build ? config.edit!.build(body, row!) : { ...body, version: row!.version };

		const message = mode === "edit" ? config.edit!.confirm?.(body, row!) : undefined;
		if (message) return setConfirm({ body, message });
		await save(body);
	}

	async function save(body: Row) {
		setBusy(true);
		try {
			const path = mode === "create" ? (config.create!.path ?? config.path) : config.edit!.path(row!);
			const r = await api<Row>(path, {
				method: mode === "create" ? "POST" : (config.edit!.method ?? "PATCH"),
				body,
				idempotencyKey: mode === "create" ? idemKey.current : undefined,
			});
			await invalidateApi(qc, config.path);
			toast.success(mode === "create" ? "Created." : "Saved.");
			onSaved(r.data ?? {}, mode);
		} catch (err) {
			if (isApiError(err)) {
				if (err.code === "VERSION_CONFLICT" && row) {
					const latest = await api<Row>(config.edit!.path(row)).then((r) => r.data).catch(() => null);
					setConflict({ mine: body, latest });
				} else if (err.fields.length) {
					setErrors(err.fieldMap());
					setFormError(err.code === "VALIDATION_FAILED" ? "Fix the highlighted fields." : err.message);
					focusFirst();
				} else if (err.code === "DUPLICATE" || err.code === "CONFLICT") {
					setFormError(err.message);
				} else {
					setFormError(describeError(err));
				}
			} else setFormError(describeError(err));
		} finally {
			setBusy(false);
		}
	}

	function focusFirst() {
		requestAnimationFrame(() => document.querySelector<HTMLElement>("dialog[open] [aria-invalid='true']")?.focus());
	}

	const title = mode === "create" ? (config.create!.title ?? config.create!.label) : `Edit ${config.rowLabel?.(row!) ?? config.title}`;

	return (
		<>
			<SlideDrawer
				open
				onClose={busy ? undefined : onClose}
				size={doc ? "xl" : "md"}
				title={title}
				footer={
					<>
						{doc?.postOnCreate && (
							<div className="mr-auto">
								<Checkbox label="Post immediately" description="Posting locks the document." checked={postNow} onCheckedChange={setPostNow} />
							</div>
						)}
						<Button variant="neutral" onClick={onClose} disabled={busy}>
							Cancel
						</Button>
						<Button type="submit" form="record-form" loading={busy}>
							{mode === "create" ? (postNow ? "Create and post" : (doc ? "Save draft" : "Create")) : "Save changes"}
						</Button>
					</>
				}
			>
				<form id="record-form" noValidate onSubmit={submit} className="flex flex-col gap-5">
					{formError && <Callout tone="danger">{formError}</Callout>}
					<div className={doc ? "grid gap-4 sm:grid-cols-2" : "flex flex-col gap-5"}>
						{fields.map((f) => (
							<FormField key={f.name} def={f} value={values[f.name]} error={errors[f.name]} onChange={(v) => setValues((s) => ({ ...s, [f.name]: v }))} />
						))}
					</div>

					{doc && (
						<section aria-label="Lines" className="space-y-3">
							<div className="flex items-center justify-between">
								<h3 className="text-sm font-semibold text-text-900">Lines</h3>
								<Button type="button" size="sm" variant="secondary" leftIcon={<Plus />} onClick={() => setLines((l) => [...l, newLine()])}>
									Add line
								</Button>
							</div>
							<div className="space-y-2">
								{lines.map((l, i) => (
									<div key={l.key} className="flex items-start gap-2 rounded-lg border border-text-200 p-3">
										<div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
											{lineFields.map((f) => (
												<FormField
													key={f.name}
													def={f}
													value={l.values[f.name]}
													labelFor={l.labels[f.name]}
													error={errors[`lines[${i}].${f.name}`]}
													onChange={(v, label) =>
														setLines((all) =>
															all.map((x, xi) =>
																xi === i ? { ...x, values: { ...x.values, [f.name]: v }, labels: { ...x.labels, [f.name]: label ?? x.labels[f.name] } } : x,
															),
														)
													}
												/>
											))}
										</div>
										<IconButton
											variant="ghost"
											tone="destructive"
											size="sm"
											icon={<Trash2 />}
											aria-label={`Remove line ${i + 1}`}
											onClick={() => setLines((all) => all.filter((_, xi) => xi !== i))}
										/>
									</div>
								))}
							</div>
						</section>
					)}
				</form>
			</SlideDrawer>

			{confirm && (
				<ConfirmDialog open tone="warning" title="Save this change?" description={confirm.message} confirmLabel="Save"
					onCancel={() => setConfirm(undefined)}
					onConfirm={async () => { const b = confirm.body; setConfirm(undefined); await save(b); }} />
			)}

			{conflict && row && (
				<ConflictDialog
					open
					mine={conflict.mine}
					latest={conflict.latest}
					loaded={row}
					onClose={() => setConflict(undefined)}
					onReload={() => onReload(conflict.latest!)}
				/>
			)}
		</>
	);
}

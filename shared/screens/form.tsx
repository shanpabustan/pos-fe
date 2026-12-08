// shared/screens/form.tsx — config-driven form fields: render, validate, build
// the request body. Values are kept as strings (money and quantity must stay
// decimal strings end to end) and only converted when the body is built.
// Server `fields[]` errors are shown inline under the matching field.
"use client";

import { Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useApiList } from "@/shared/api/hooks";
import { isDecimalString } from "@/shared/lib/money";
import { Checkbox } from "@/shared/ui/Checkbox";
import { Field } from "@/shared/ui/Field";
import { Input } from "@/shared/ui/Input";
import { Select } from "@/shared/ui/Select";
import { Textarea } from "@/shared/ui/Textarea";
import type { FieldDef, Lookup, Option, Row } from "./types";

export type Values = Record<string, string | boolean>;

export function initialValues(fields: FieldDef[], row?: Row): Values {
	const v: Values = {};
	for (const f of fields) {
		const existing = row?.[f.name];
		if (f.type === "checkbox") v[f.name] = existing === undefined ? Boolean(f.default) : Boolean(existing);
		else if (f.type === "json") v[f.name] = existing === undefined || existing === null ? String(f.default ?? "") : JSON.stringify(existing, null, 2);
		else v[f.name] = existing === undefined || existing === null ? String(f.default ?? "") : String(existing);
	}
	return v;
}

export const visibleFields = (fields: FieldDef[], mode: "create" | "edit", hasModule: (m: string) => boolean) =>
	fields.filter((f) => (mode === "create" ? !f.editOnly : !f.createOnly) && (!f.module || hasModule(f.module)));

/** Client-side checks. Mirrors the common server rules; the server stays the authority. */
export function validate(fields: FieldDef[], values: Values, prefix = ""): Record<string, string> {
	const errors: Record<string, string> = {};
	for (const f of fields) {
		const raw = values[f.name];
		const key = `${prefix}${f.name}`;
		if (f.type === "checkbox") continue;
		const s = String(raw ?? "").trim();
		if (!s) {
			if (f.required) errors[key] = `${f.label} is required.`;
			continue;
		}
		if ((f.type === "money" || f.type === "qty" || f.type === "number") && !/^-?\d*\.?\d+$/.test(s)) errors[key] = "Enter a number, e.g. 12.50.";
		else if ((f.type === "money" || f.type === "qty") && !isDecimalString(s) && !s.startsWith("-")) errors[key] = "Enter a number, e.g. 12.50.";
		else if (f.type === "integer" && !/^-?\d+$/.test(s)) errors[key] = "Enter a whole number.";
		else if (f.type === "email" && !/^\S+@\S+\.\S+$/.test(s)) errors[key] = "Enter a valid email.";
		else if (f.type === "json") {
			try {
				JSON.parse(s);
			} catch {
				errors[key] = "Enter valid JSON.";
			}
		}
	}
	return errors;
}

/** Empty optional fields are omitted. Money and quantities stay strings. */
export function buildBody(fields: FieldDef[], values: Values): Row {
	const body: Row = {};
	for (const f of fields) {
		const raw = values[f.name];
		if (f.type === "checkbox") {
			body[f.name] = Boolean(raw);
			continue;
		}
		const s = String(raw ?? "").trim();
		if (!s) continue;
		if (f.type === "integer") body[f.name] = f.asString ? s : Number(s);
		else if (f.type === "number") body[f.name] = f.asString ? s : Number(s);
		else if (f.type === "json") body[f.name] = JSON.parse(s);
		else body[f.name] = s;
	}
	return body;
}

function lookupLabel(l: Lookup, row: Row) {
	if (typeof l.label === "function") return l.label(row);
	const key = l.label ?? "name";
	const code = row.code && key === "name" ? `${row.code} · ` : "";
	return `${code}${row[key] ?? row.id}`;
}

export function useLookupOptions(l?: Lookup): { options: Option[]; loading: boolean } {
	const q = useApiList(l?.path ?? "", { limit: 200, ...l?.params }, { enabled: !!l });
	const vk = l?.valueKey ?? "id";
	return { options: (q.data?.items ?? []).map((r) => ({ value: String(r[vk]), label: lookupLabel(l!, r) })), loading: q.isLoading };
}

function LookupSelect({ lookup, ...props }: { lookup: Lookup; value: string; onChange: (v: string) => void; placeholder?: string }) {
	const { options, loading } = useLookupOptions(lookup);
	return (
		<Select
			value={props.value}
			onChange={(e) => props.onChange(e.target.value)}
			placeholder={loading ? "Loading…" : (props.placeholder ?? "Select…")}
			options={options}
		/>
	);
}

type VariantHit = { id: string; label: string };

/** Search products, pick a variant. Typing searches; Enter picks the first hit (scanner friendly). */
export function VariantPicker({ value, onChange, label }: { value: string; onChange: (id: string, label?: string) => void; label?: string }) {
	const [text, setText] = useState("");
	const [debounced, setDebounced] = useState("");
	const [open, setOpen] = useState(false);
	const box = useRef<HTMLDivElement>(null);

	useEffect(() => {
		const t = setTimeout(() => setDebounced(text.trim()), 250);
		return () => clearTimeout(t);
	}, [text]);
	useEffect(() => {
		const close = (e: MouseEvent) => {
			if (!box.current?.contains(e.target as Node)) setOpen(false);
		};
		document.addEventListener("mousedown", close);
		return () => document.removeEventListener("mousedown", close);
	}, []);

	const q = useApiList("/catalog/products", { q: debounced, limit: 15 }, { enabled: debounced.length >= 2 });
	const hits: VariantHit[] = (q.data?.items ?? []).flatMap((p) =>
		((p.variants as Row[] | undefined) ?? []).map((v) => ({
			id: String(v.id),
			label: [v.sku, p.name, v.label].filter(Boolean).join(" · "),
		})),
	);

	return (
		<div ref={box} className="relative">
			<Input
				leftIcon={<Search />}
				value={open || !value ? text : (label ?? value)}
				placeholder="Search name, SKU or scan barcode"
				onFocus={() => setOpen(true)}
				onChange={(e) => {
					setText(e.target.value);
					setOpen(true);
					if (value) onChange("");
				}}
				onKeyDown={(e) => {
					if (e.key === "Enter" && hits[0]) {
						e.preventDefault();
						onChange(hits[0].id, hits[0].label);
						setText("");
						setOpen(false);
					}
				}}
			/>
			{open && debounced.length >= 2 && (
				<ul className="absolute z-30 mt-1 max-h-60 w-full min-w-64 overflow-auto rounded-lg border border-text-200 bg-surface py-1 shadow-lg">
					{q.isLoading ? (
						<li className="px-3 py-2 text-sm text-text-500">Searching…</li>
					) : hits.length === 0 ? (
						<li className="px-3 py-2 text-sm text-text-500">No variants found.</li>
					) : (
						hits.map((h) => (
							<li key={h.id}>
								<button
									type="button"
									className="w-full cursor-pointer px-3 py-2 text-left text-sm hover:bg-brand-subtle focus-visible:bg-brand-subtle"
									onClick={() => {
										onChange(h.id, h.label);
										setText("");
										setOpen(false);
									}}
								>
									{h.label}
								</button>
							</li>
						))
					)}
				</ul>
			)}
		</div>
	);
}

export function FormField({
	def,
	value,
	onChange,
	error,
	labelFor,
	bare,
}: {
	def: FieldDef;
	value: string | boolean;
	onChange: (v: string | boolean, label?: string) => void;
	error?: string;
	labelFor?: string;
	/** No label (used inside a line grid whose header is the label). */
	bare?: boolean;
}) {
	const s = String(value ?? "");
	let control;
	switch (def.type) {
		case "checkbox":
			control = <Checkbox label={def.label} checked={Boolean(value)} onCheckedChange={(c) => onChange(c)} />;
			return (
				<div className="flex flex-col gap-1">
					{control}
					{def.helper && <p className="text-sm text-field-muted">{def.helper}</p>}
				</div>
			);
		case "textarea":
		case "json":
			control = <Textarea rows={def.type === "json" ? 5 : 3} value={s} placeholder={def.placeholder} onChange={(e) => onChange(e.target.value)} className={def.type === "json" ? "font-mono text-xs" : undefined} />;
			break;
		case "select":
			control = <Select value={s} onChange={(e) => onChange(e.target.value)} options={def.options ?? []} placeholder={def.required ? "Select…" : "None"} />;
			break;
		case "lookup":
			control = <LookupSelect lookup={def.lookup!} value={s} onChange={(v) => onChange(v)} placeholder={def.required ? "Select…" : "None"} />;
			break;
		case "variant":
			control = <VariantPicker value={s} label={labelFor} onChange={(id, label) => onChange(id, label)} />;
			break;
		case "date":
			control = <Input type="date" value={s} onChange={(e) => onChange(e.target.value)} />;
			break;
		case "money":
		case "qty":
		case "number":
		case "integer":
			control = <Input inputMode="decimal" value={s} placeholder={def.placeholder ?? (def.type === "money" ? "0.00" : def.type === "qty" ? "0.000" : "")} onChange={(e) => onChange(e.target.value)} className="tabular-nums" />;
			break;
		default:
			control = <Input type={def.type === "email" || def.type === "password" ? def.type : "text"} value={s} placeholder={def.placeholder} onChange={(e) => onChange(e.target.value)} autoComplete="off" />;
	}
	return (
		<Field label={bare ? undefined : def.label} required={def.required} helper={bare ? undefined : def.helper} error={error}>
			{control}
		</Field>
	);
}

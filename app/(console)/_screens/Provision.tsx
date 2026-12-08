"use client";

import Link from "next/link";
import { Check, Copy, LifeBuoy, Link2 } from "lucide-react";
import { useRef, useState } from "react";
import { api, describeError, isApiError } from "@/shared/api/client";
import { useApiList } from "@/shared/api/hooks";
import { AccessGuard } from "@/shared/auth/session";
import { humanize } from "@/shared/lib/format";
import { uuidv7 } from "@/shared/lib/uuid";
import { PairingCodeDialog } from "@/shared/screens/PairingCodeDialog";
import type { Row } from "@/shared/screens/types";
import { Button, buttonStyles } from "@/shared/ui/Button";
import { Callout } from "@/shared/ui/Callout";
import { Checkbox } from "@/shared/ui/Checkbox";
import { DetailsCard, ReviewField } from "@/shared/ui/DetailsCard";
import { Field } from "@/shared/ui/Field";
import { Input } from "@/shared/ui/Input";
import { SecretRevealModal } from "@/shared/ui/SecretRevealModal";
import { Select } from "@/shared/ui/Select";
import { Stepper } from "@/shared/ui/Stepper";

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const EXTRA_MODULES = ["fnb", "loyalty", "lot_tracking", "serial_tracking", "multi_currency", "franchise", "fiscal_ph_bir"];
// A country sets the defaults; each can still be overridden below.
const COUNTRIES: Record<string, string> = { PH: "Philippines (PHP, Asia/Manila, 12% VAT)", SG: "Singapore", US: "United States", AU: "Australia", MY: "Malaysia" };

type Form = Record<string, string> & { modules?: string };

export function Provision() {
	const [step, setStep] = useState(0);
	const [f, setF] = useState<Form>({ status: "trial", country_code: "PH", location_type: "store", legal_name: "", tax_id: "" });
	const [modules, setModules] = useState<string[]>([]);
	const [errors, setErrors] = useState<Record<string, string>>({});
	const [busy, setBusy] = useState(false);
	const [formError, setFormError] = useState<string>();
	const [result, setResult] = useState<Row>();
	const [secret, setSecret] = useState(false);
	const [pairing, setPairing] = useState(false);
	const [copied, setCopied] = useState(false);
	const key = useRef(uuidv7());
	const plans = useApiList("/platform/plans", { limit: 100 });
	const set = (k: string) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }));

	function validate(s: number) {
		const e: Record<string, string> = {};
		if (s === 0) {
			if (!f.name?.trim()) e.name = "Enter the business name.";
			if (!f.slug || !SLUG.test(f.slug)) e.slug = "Use lowercase letters, digits and hyphens, e.g. acme-foods.";
		}
		if (s === 1 && !f.plan_code) e.plan_code = "Choose a plan.";
		if (s === 2) {
			if (!/^\S+@\S+\.\S+$/.test(f.owner_email ?? "")) e.owner_email = "Enter a valid email.";
			if (!f.owner_name?.trim()) e.owner_name = "Enter the owner's name.";
			if (f.owner_password && f.owner_password.length < 8) e.owner_password = "Use at least 8 characters, or leave blank to generate one.";
		}
		if (s === 3 && (f.loc_code || f.loc_name) && !(f.loc_code && f.loc_name)) e.loc_code = "Give the store both a code and a name, or leave both blank.";
		setErrors(e);
		return Object.keys(e).length === 0;
	}

	async function submit() {
		setBusy(true);
		setFormError(undefined);
		const body: Row = {
			name: f.name.trim(), slug: f.slug, country_code: f.country_code, status: f.status, plan_code: f.plan_code, modules,
			...(f.base_currency && { base_currency: f.base_currency }), ...(f.timezone && { timezone: f.timezone }), ...(f.vat_rate && { vat_rate: f.vat_rate }),
			owner: { email: f.owner_email.trim(), display_name: f.owner_name.trim(), ...(f.owner_password && { password: f.owner_password }) },
			...(f.legal_name && { legal_entity: { registered_name: f.legal_name, tax_id: f.tax_id || undefined } }),
			...(f.loc_code && { location: { code: f.loc_code, name: f.loc_name, location_type: f.location_type } }),
			...(f.term_code && { terminal: { code: f.term_code, name: f.term_name || f.term_code } }),
		};
		try {
			// One atomic call: a failure leaves nothing behind, so it is safe to retry with the same key.
			const r = await api<Row>("/platform/tenants", { method: "POST", body, idempotencyKey: key.current });
			setResult(r.data);
			if (r.data.owner?.temporary_password ?? r.data.temporary_password) setSecret(true);
		} catch (err) {
			if (isApiError(err) && err.fields.length) {
				setErrors(err.fieldMap());
				setFormError("Fix the highlighted fields, then try again.");
				setStep(err.fields.some((x) => x.field.startsWith("owner")) ? 2 : err.fields.some((x) => /^(plan|modules)/.test(x.field)) ? 1 : 0);
			} else setFormError(describeError(err));
		} finally {
			setBusy(false);
		}
	}

	if (result) {
		const tenantId = String(result.tenant_id ?? result.id ?? result.tenant?.id);
		const terminalId = result.terminal_id ?? result.terminal?.id;
		const temp = String(result.owner?.temporary_password ?? result.temporary_password ?? "");
		const welcome = `Welcome to ${f.name}!\nSign in: ${typeof window !== "undefined" ? window.location.origin.replace(/\/console.*/, "") : ""}/login\nEmail: ${f.owner_email}\n${temp ? `Temporary password: ${temp}\nPlease change it after you sign in.` : "Use your existing password."}`;
		return (
			<AccessGuard perm="console.provision">
				<div className="max-w-3xl space-y-5">
					<Callout tone="success">{f.name} is ready. It already has six roles, units, VAT categories, tenders, a retail price list, reason codes and numbering.</Callout>
					<DetailsCard title="What was created" columns={2}>
						{Object.entries(result).filter(([, v]) => typeof v === "string").map(([k, v]) => <ReviewField key={k} label={humanize(k)} value={<span className="break-all font-mono text-xs">{String(v)}</span>} />)}
					</DetailsCard>
					<div className="flex flex-wrap gap-2">
						<Link href={`/console/tenants/${tenantId}?tab=support`} className={buttonStyles({})}><LifeBuoy /> Open support session</Link>
						<Button variant="secondary" leftIcon={<Link2 />} disabled={!terminalId} onClick={() => setPairing(true)}>Pair the terminal</Button>
						<Button variant="secondary" leftIcon={copied ? <Check /> : <Copy />} onClick={async () => { await navigator.clipboard.writeText(welcome); setCopied(true); setTimeout(() => setCopied(false), 2000); }}>{copied ? "Copied" : "Copy owner's welcome details"}</Button>
						<Link href="/console/tenants" className={buttonStyles({ variant: "neutral" })}>All tenants</Link>
					</div>
				</div>
				{temp && <SecretRevealModal open={secret} title="Owner's temporary password" label={`Password for ${f.owner_email}`} value={temp} onDone={() => setSecret(false)} />}
				{pairing && terminalId && <PairingCodeDialog pairPath={`/platform/tenants/${tenantId}/terminals/${terminalId}/pairing-code`} label={`${f.term_code ?? "Terminal"}`} onClose={() => setPairing(false)} />}
			</AccessGuard>
		);
	}

	return (
		<AccessGuard perm="console.provision">
			<div className="max-w-3xl space-y-6">
				<div className="space-y-1">
					<h2 className="text-2xl font-semibold tracking-tight text-text-900">Provision a tenant</h2>
					<p className="text-sm text-text-500">Four short steps, sent as one atomic request.</p>
				</div>
				<Stepper steps={["Business", "Plan & modules", "Owner", "First store"]} current={step} />
				<section className="space-y-4 rounded-xl border border-text-200 bg-surface p-5">
					{formError && <Callout tone="danger">{formError}</Callout>}
					{step === 0 && (
						<div className="grid gap-4 sm:grid-cols-2">
							<Field label="Business name" required error={errors.name}><Input autoFocus value={f.name ?? ""} onChange={set("name")} /></Field>
							<Field label="Short name (slug)" required helper="Lowercase letters, digits and hyphens. It is the tenant's address." error={errors.slug}><Input value={f.slug ?? ""} onChange={(e) => setF((s) => ({ ...s, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") }))} /></Field>
							<Field label="Country" helper="Sets the default currency, timezone and VAT."><Select value={f.country_code} onChange={set("country_code")} options={Object.entries(COUNTRIES).map(([v, l]) => ({ value: v, label: l }))} /></Field>
							<Field label="Starts as"><Select value={f.status} onChange={set("status")} options={[{ value: "trial", label: "Trial" }, { value: "active", label: "Active" }]} /></Field>
							<Field label="Currency" helper="Optional override"><Input value={f.base_currency ?? ""} onChange={set("base_currency")} placeholder="PHP" /></Field>
							<Field label="Timezone" helper="Optional override"><Input value={f.timezone ?? ""} onChange={set("timezone")} placeholder="Asia/Manila" /></Field>
							<Field label="VAT rate %" helper="Optional override"><Input inputMode="decimal" value={f.vat_rate ?? ""} onChange={set("vat_rate")} placeholder="12" /></Field>
						</div>
					)}
					{step === 1 && (
						<div className="space-y-4">
							<Field label="Plan" required error={errors.plan_code}><Select value={f.plan_code ?? ""} onChange={set("plan_code")} placeholder="Choose a plan" options={(plans.data?.items ?? []).map((p) => ({ value: String(p.code), label: String(p.name ?? p.code) }))} /></Field>
							<fieldset className="space-y-2"><legend className="mb-1 text-sm font-medium text-text-900">Extra modules</legend><p className="text-sm text-text-500">For example, F&amp;B for a restaurant.</p>
								<div className="grid gap-2 sm:grid-cols-2">{EXTRA_MODULES.map((m) => <Checkbox key={m} label={humanize(m)} checked={modules.includes(m)} onCheckedChange={(c) => setModules((all) => (c ? [...all, m] : all.filter((x) => x !== m)))} />)}</div>
							</fieldset>
						</div>
					)}
					{step === 2 && (
						<div className="grid gap-4 sm:grid-cols-2">
							<Field label="Owner email" required error={errors.owner_email ?? errors["owner.email"]}><Input type="email" autoFocus value={f.owner_email ?? ""} onChange={set("owner_email")} /></Field>
							<Field label="Owner name" required error={errors.owner_name ?? errors["owner.display_name"]}><Input value={f.owner_name ?? ""} onChange={set("owner_name")} /></Field>
							<div className="sm:col-span-2"><Field label="Password" helper="Leave blank for a new owner to get a temporary password, shown once. An existing user keeps their password." error={errors.owner_password}><Input type="password" autoComplete="new-password" value={f.owner_password ?? ""} onChange={set("owner_password")} /></Field></div>
						</div>
					)}
					{step === 3 && (
						<div className="space-y-4">
							<p className="text-sm text-text-500">Optional. Skip it and add stores later from the Back Office.</p>
							<div className="grid gap-4 sm:grid-cols-2">
								<Field label="Registered name"><Input value={f.legal_name ?? ""} onChange={set("legal_name")} /></Field>
								<Field label="Tax ID (TIN)"><Input value={f.tax_id ?? ""} onChange={set("tax_id")} /></Field>
								<Field label="Store code" error={errors.loc_code}><Input value={f.loc_code ?? ""} onChange={set("loc_code")} placeholder="STORE-001" /></Field>
								<Field label="Store name"><Input value={f.loc_name ?? ""} onChange={set("loc_name")} /></Field>
								<Field label="Store type"><Select value={f.location_type} onChange={set("location_type")} options={[{ value: "store", label: "Store" }, { value: "warehouse", label: "Warehouse" }]} /></Field>
								<div />
								<Field label="Terminal code"><Input value={f.term_code ?? ""} onChange={set("term_code")} placeholder="POS-01" /></Field>
								<Field label="Terminal name"><Input value={f.term_name ?? ""} onChange={set("term_name")} /></Field>
							</div>
						</div>
					)}
					<div className="flex justify-between gap-3 pt-2">
						<Button variant="neutral" disabled={step === 0 || busy} onClick={() => setStep((s) => s - 1)}>Back</Button>
						{step < 3 ? <Button onClick={() => validate(step) && setStep((s) => s + 1)}>Next</Button> : <Button loading={busy} onClick={() => validate(3) && submit()}>Provision tenant</Button>}
					</div>
				</section>
			</div>
		</AccessGuard>
	);
}

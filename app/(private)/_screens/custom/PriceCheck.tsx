"use client";

import { Search } from "lucide-react";
import { useState } from "react";
import { api, describeError } from "@/shared/api/client";
import { AccessGuard } from "@/shared/auth/session";
import { humanize } from "@/shared/lib/format";
import { FormField } from "@/shared/screens/form";
import { renderValue } from "@/shared/screens/cells";
import type { Row } from "@/shared/screens/types";
import { Button } from "@/shared/ui/Button";
import { Callout } from "@/shared/ui/Callout";
import { DetailsCard, ReviewField } from "@/shared/ui/DetailsCard";

/** Which price list or rule wins for an item at a location, and why. */
export function PriceCheck() {
	const [v, setV] = useState({ location_id: "", variant_id: "", uom_id: "", qty: "1" });
	const [errors, setErrors] = useState<Record<string, string>>({});
	const [result, setResult] = useState<Row>();
	const [error, setError] = useState<string>();
	const [busy, setBusy] = useState(false);
	const set = (k: keyof typeof v) => (val: string | boolean) => setV((s) => ({ ...s, [k]: String(val) }));

	async function go(e: React.FormEvent) {
		e.preventDefault();
		const errs: Record<string, string> = {};
		if (!v.location_id) errs.location_id = "Pick a location.";
		if (!v.variant_id) errs.variant_id = "Pick an item.";
		if (!/^\d*\.?\d+$/.test(v.qty)) errs.qty = "Enter a quantity.";
		setErrors(errs);
		if (Object.keys(errs).length) return;
		setBusy(true);
		setError(undefined);
		try {
			setResult((await api<Row>("/pricing/resolve", { query: { ...v } })).data);
		} catch (err) {
			setResult(undefined);
			setError(describeError(err));
		} finally {
			setBusy(false);
		}
	}

	const simple = Object.entries(result ?? {}).filter(([, x]) => x !== null && typeof x !== "object");
	return (
		<AccessGuard perm="pricing.manage">
			<div className="max-w-3xl space-y-5">
				<div className="space-y-1">
					<h2 className="text-2xl font-semibold tracking-tight text-text-900">Price check</h2>
					<p className="text-sm text-text-500">See the price a customer would get, and which list or rule set it.</p>
				</div>
				<form noValidate onSubmit={go} className="grid gap-4 rounded-xl border border-text-200 bg-surface p-5 sm:grid-cols-2">
					<FormField def={{ name: "location_id", label: "Location", type: "lookup", lookup: { path: "/org/locations" }, required: true }} value={v.location_id} error={errors.location_id} onChange={set("location_id")} />
					<FormField def={{ name: "variant_id", label: "Item", type: "variant", required: true }} value={v.variant_id} error={errors.variant_id} onChange={set("variant_id")} />
					<FormField def={{ name: "uom_id", label: "Unit", type: "lookup", lookup: { path: "/catalog/uoms" }, helper: "Defaults to the item's base unit." }} value={v.uom_id} onChange={set("uom_id")} />
					<FormField def={{ name: "qty", label: "Quantity", type: "qty", required: true }} value={v.qty} error={errors.qty} onChange={set("qty")} />
					<div className="sm:col-span-2">
						<Button type="submit" leftIcon={<Search />} loading={busy}>
							Check price
						</Button>
					</div>
				</form>
				{error && <Callout tone="danger">{error}</Callout>}
				{result && (
					<DetailsCard title="Result" columns={2}>
						{simple.map(([k, x]) => (
							<ReviewField key={k} label={humanize(k)} value={renderValue(/(price|amount|total|cost)/.test(k) ? "money" : undefined, x)} />
						))}
					</DetailsCard>
				)}
			</div>
		</AccessGuard>
	);
}

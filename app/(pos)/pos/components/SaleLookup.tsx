"use client";

import { RotateCcw, Search, Ban } from "lucide-react";
import { useState } from "react";
import { api, describeError } from "@/shared/api/client";
import { useSession } from "@/shared/auth/session";
import { add, dec, formatMoney, formatQty, mul, toMoney, toQty } from "@/shared/lib/money";
import { uuidv7 } from "@/shared/lib/uuid";
import { requestOverride } from "@/shared/pos/override";
import type { Row } from "@/shared/screens/types";
import { Button } from "@/shared/ui/Button";
import { Callout } from "@/shared/ui/Callout";
import { Checkbox } from "@/shared/ui/Checkbox";
import { Field } from "@/shared/ui/Field";
import { Input } from "@/shared/ui/Input";
import { SearchInput } from "@/shared/ui/SearchInput";
import { Select } from "@/shared/ui/Select";
import { StatusBadge } from "@/shared/ui/StatusBadge";
import { useAppToast } from "@/shared/ui/ToastContainer";

const REASONS = ["Wrong item rung", "Customer changed their mind", "Price error", "Other"];

/** Void (§6.6) or return items against a sale found by receipt number. Both can need a supervisor. */
export function SaleLookup({ onDone }: { onDone: () => void }) {
	const toast = useAppToast();
	const { can } = useSession();
	const [docNo, setDocNo] = useState("");
	const [sale, setSale] = useState<Row>();
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string>();
	const [reason, setReason] = useState(REASONS[0]);
	const [detail, setDetail] = useState("");
	const [qty, setQty] = useState<Record<string, string>>({});
	const [restock, setRestock] = useState(true);
	const [mode, setMode] = useState<"void" | "return">();

	async function find() {
		setBusy(true);
		setError(undefined);
		setSale(undefined);
		try {
			const list = await api<Row[]>("/sales/sales", { query: { doc_no: docNo.trim(), limit: 1 } });
			const first = (Array.isArray(list.data) ? list.data : (list.data as Row).items ?? [])[0];
			if (!first) return setError("No sale with that receipt number.");
			setSale((await api<Row>(`/sales/sales/${first.id}`)).data);
		} catch (e) {
			setError(describeError(e));
		} finally {
			setBusy(false);
		}
	}

	/** Runs `fn` with a supervisor's token when the cashier lacks the permission. */
	async function guarded(permission: string, why: string, fn: (token?: string) => Promise<unknown>) {
		let token: string | undefined;
		if (!can(permission)) {
			const o = await requestOverride(permission, why);
			if (!o) return;
			token = o.token;
		}
		setBusy(true);
		try {
			await fn(token);
			onDone();
		} catch (e) {
			setError(describeError(e));
		} finally {
			setBusy(false);
		}
	}

	const lines: Row[] = sale?.lines ?? [];
	const returnable = (l: Row) => dec(l.returnable_qty ?? l.qty);
	const refund = add(...lines.map((l) => mul(qty[String(l.id)] || 0, l.unit_price ?? 0)));
	const tender = (sale?.payments as Row[] | undefined)?.[0]?.tender_type_id;

	return (
		<div className="space-y-4">
			<form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void find(); }}>
				<SearchInput className="h-12 min-w-0 flex-1" autoFocus placeholder="Receipt number or scan the receipt" aria-label="Receipt number" value={docNo} onValueChange={setDocNo} />
				<Button type="submit" size="lg" variant="secondary" leftIcon={<Search />} loading={busy && !sale} disabled={!docNo.trim()}>Find</Button>
			</form>
			{error && <Callout tone="danger">{error}</Callout>}
			{sale && (
				<div className="space-y-3">
					<div className="flex items-center justify-between rounded-xl bg-text-50 p-3">
						<div><p className="font-semibold">{String(sale.doc_no)}</p><p className="text-sm text-text-500">{formatMoney(sale.total)}</p></div>
						<StatusBadge status={String(sale.status ?? "completed")} />
					</div>
					{!mode && sale.status !== "voided" && (
						<div className="grid grid-cols-2 gap-2">
							<Button size="lg" variant="secondary" tone="destructive" leftIcon={<Ban />} onClick={() => setMode("void")}>Void sale</Button>
							<Button size="lg" variant="secondary" leftIcon={<RotateCcw />} onClick={() => setMode("return")}>Return items</Button>
						</div>
					)}
					{mode === "void" && (
						<div className="space-y-3">
							<Field label="Reason"><Select value={reason} onChange={(e) => setReason(e.target.value)} options={REASONS.map((r) => ({ value: r, label: r }))} /></Field>
							{reason === "Other" && <Field label="Details" required><Input value={detail} onChange={(e) => setDetail(e.target.value)} /></Field>}
							<Button size="xl" tone="destructive" className="w-full" loading={busy} onClick={() => guarded("sales.void", `A supervisor must approve voiding ${sale.doc_no}.`, (token) => api(`/sales/sales/${sale.id}/void`, { method: "POST", body: { reason: reason === "Other" ? detail.trim() || reason : reason }, idempotencyKey: uuidv7(), overrideToken: token }).then(() => toast.success("Sale voided.")))}>Void this sale</Button>
						</div>
					)}
					{mode === "return" && (
						<div className="space-y-3">
							<ul className="space-y-2">
								{lines.map((l) => (
									<li key={String(l.id)} className="flex items-center gap-3 rounded-lg border border-text-200 p-3">
										<div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{l.name ?? l.description}</p><p className="text-xs text-text-500">Up to {formatQty(returnable(l).toString())} · {formatMoney(l.unit_price)}</p></div>
										<Input className="h-12 w-24 text-right tabular-nums" inputMode="decimal" aria-label={`Return quantity for ${l.name}`} placeholder="0" value={qty[String(l.id)] ?? ""} onChange={(e) => setQty((q) => ({ ...q, [String(l.id)]: e.target.value }))} />
									</li>
								))}
							</ul>
							<Checkbox label="Return the items to stock" checked={restock} onCheckedChange={setRestock} />
							<div className="flex items-baseline justify-between rounded-xl bg-text-50 p-3"><span className="text-sm text-text-500">Refund</span><span className="text-2xl font-bold tabular-nums">{formatMoney(refund)}</span></div>
							<Button size="xl" className="w-full" loading={busy} disabled={refund.lte(0) || lines.some((l) => dec(qty[String(l.id)] || 0).gt(returnable(l)))}
								onClick={() => guarded("sales.refund", `A supervisor must approve a refund on ${sale.doc_no}.`, (token) => api("/sales/returns", { method: "POST", idempotencyKey: uuidv7(), overrideToken: token, body: { sale_id: sale.id, lines: lines.filter((l) => dec(qty[String(l.id)] || 0).gt(0)).map((l) => ({ sale_line_id: l.id, qty: toQty(qty[String(l.id)]), restock })), payments: [{ tender_type_id: tender, amount: toMoney(refund) }] } }).then(() => toast.success("Return recorded.")))}>Refund {formatMoney(refund)}</Button>
						</div>
					)}
				</div>
			)}
		</div>
	);
}

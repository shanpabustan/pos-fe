"use client";

import { Banknote, CreditCard, Gift, Smartphone, Star, Trash2, Wallet } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { uuidv7 } from "@/shared/lib/uuid";
import { api, describeError, isApiError } from "@/shared/api/client";
import { useConn, offlineUsage } from "@/shared/pos/connectivity";
import { getOfflineStore } from "@/shared/offline/store";
import { useSession, userDisplayName } from "@/shared/auth/session";
import { add, dec, formatMoney, mul, toMoney, toQty } from "@/shared/lib/money";
import { openDrawer, printReceipt, type Receipt } from "@/shared/pos/printing";
import { basketTotals, usePos, type Device, type Shift } from "@/shared/pos/store";
import { enqueueSale, nextReceiptNumber, outboxItems } from "@/shared/pos/sync";
import type { Row } from "@/shared/screens/types";
import { Button, IconButton } from "@/shared/ui/Button";
import { Callout } from "@/shared/ui/Callout";
import { Dialog } from "@/shared/ui/Dialog";
import { Field } from "@/shared/ui/Field";
import { Input } from "@/shared/ui/Input";

type Payment = { id: string; tender: Row; amount: string; reference?: string; last4?: string; authCode?: string; account?: Row };

const kindIcon = (kind: string) => (/cash/i.test(kind) ? Banknote : /card/i.test(kind) ? CreditCard : /wallet|gcash|maya/i.test(kind) ? Smartphone : /gift/i.test(kind) ? Gift : /point/i.test(kind) ? Star : Wallet);
const isCash = (t: Row) => /cash/i.test(String(t.kind ?? t.code));

/** business_date is the store's trading day, in the location's timezone. */
function businessDate(tz?: string) {
	try {
		return new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date());
	} catch {
		return new Date().toISOString().slice(0, 10);
	}
}

export type TabPayment = { orderId: string; lines: { name: string; qty: string; unitPrice: string }[] };

/** Pays a basket (POST /sales/sales) or, with `tab`, closes an F&B tab (POST /fnb/orders/:id/close). */
export function PaymentSheet({ device, shift, total, tab, onClose, onPaid }: { device: Device; shift: Shift; total: string; tab?: TabPayment; onClose: () => void; onPaid: (change: string) => void }) {
	const { me } = useSession();
	const conn = useConn();
	const basket = usePos((s) => s.basket);
	const cashier = usePos((s) => s.cashier);
	const [txnId] = useState(() => uuidv7());
	const clearBasket = usePos((s) => s.clearBasket);
	const [tenders, setTenders] = useState<Row[]>([]);
	const [payments, setPayments] = useState<Payment[]>([]);
	const [active, setActive] = useState<Row>();
	const [amount, setAmount] = useState("");
	const [ref, setRef] = useState("");
	const [last4, setLast4] = useState("");
	const [auth, setAuth] = useState("");
	const [accountNo, setAccountNo] = useState("");
	const [account, setAccount] = useState<Row>();
	const [error, setError] = useState<string>();
	const [busy, setBusy] = useState(false);

	useEffect(() => { void getOfflineStore().getAll<Row>("tenders").then((t) => setTenders(t.filter((x) => x.is_active !== false && x.enabled !== false))); }, []);

	const paid = useMemo(() => add(...payments.map((p) => p.amount)), [payments]);
	const remaining = dec(total).minus(paid);
	const due = remaining.gt(0) ? remaining : dec(0);
	// Change only comes from tenders that allow it, and only up to the cash tendered.
	const cashPaid = add(...payments.filter((p) => p.tender.allows_change ?? isCash(p.tender)).map((p) => p.amount));
	const change = paid.gt(total) ? dec(paid).minus(total) : dec(0);
	const changeOk = change.lte(cashPaid);
	const canComplete = payments.length > 0 && remaining.lte(0) && changeOk;
	const needsRef = active && (active.requires_reference || (!isCash(active) && !/stored|gift|credit|point/i.test(String(active.kind))));
	const stored = active && /gift|credit|stored|point/i.test(String(active.kind ?? active.code));

	function pick(t: Row) {
		setActive(t);
		setAmount(due.toFixed(2));
		setRef(""); setLast4(""); setAuth(""); setAccountNo(""); setAccount(undefined); setError(undefined);
	}

	async function lookup() {
		if (!conn.online) return setError("Gift card and store credit balances need a connection.");
		try {
			const r = await api<Row[]>("/stored-value/accounts", { query: { account_no: accountNo.trim() }, noRedirect: true });
			const a = (Array.isArray(r.data) ? r.data : (r.data as Row).items ?? [])[0];
			if (!a) return setError("No account with that number.");
			setAccount(a);
			setAmount(dec(a.balance).lt(due) ? toMoney(a.balance) : due.toFixed(2));
			setError(undefined);
		} catch (e) { setError(describeError(e)); }
	}

	function addPayment() {
		if (!active) return;
		if (!/^\d*\.?\d+$/.test(amount) || dec(amount).lte(0)) return setError("Enter an amount above zero.");
		if (needsRef && !ref.trim()) return setError("Enter the reference number from the terminal or app.");
		if (stored && !account) return setError("Look up the card or account first.");
		if (account && dec(amount).gt(account.balance)) return setError(`Balance is only ${formatMoney(account.balance)}.`);
		const allowsChange = active.allows_change ?? isCash(active);
		if (!allowsChange && dec(amount).gt(due)) return setError(`${active.name} can't give change. The most you can take is ${formatMoney(due)}.`);
		setPayments((p) => [...p, { id: crypto.randomUUID(), tender: active, amount: toMoney(amount), reference: ref.trim() || undefined, last4: last4 || undefined, authCode: auth || undefined, account }]);
		setActive(undefined); setError(undefined);
	}

	async function complete() {
		setBusy(true);
		setError(undefined);
		const tz = device.timezone;
		const payload: Row = {
			client_txn_id: tab ? txnId : basket.id,
			...(cashier && { cashier_membership_id: cashier.membershipId }),
			terminal_id: device.terminalId,
			cash_session_id: shift.cashSessionId,
			business_date: businessDate(tz),
			captured_at: new Date().toISOString(),
			...(basket.customer && { customer_id: basket.customer.id }),
			lines: basket.lines.map((l) => ({ variant_id: l.variantId, ...(l.uomId && { uom_id: l.uomId }), qty: toQty(l.qty), unit_price: toMoney(l.unitPrice), ...(l.note && { note: l.note }), ...(l.approvedBy && { approved_by: l.approvedBy }) })),
			discounts: basket.discounts.map((d) => ({ discount_type_id: d.typeId, ...(d.captured && { captured: d.captured }), ...(d.approvedBy && { approved_by: d.approvedBy }) })),
			payments: payments.map((p) => ({ tender_type_id: p.tender.id, amount: p.amount, ...(p.reference && { reference: p.reference }), ...(p.last4 && { card_last4: p.last4 }), ...(p.authCode && { auth_code: p.authCode }), ...(p.account && { stored_value_account_id: p.account.id }) })),
		};
		const receiptLines = tab ? tab.lines : basket.lines;
		const totals = tab ? { subtotal: dec(total), discount: dec(0) } : basketTotals(basket);
		const receiptBase = (docNo: string | undefined, offline: boolean, changeStr: string): Receipt => ({
			storeName: device.locationName, docNo, at: payload.captured_at, timezone: tz, cashier: userDisplayName(me), offline,
			lines: receiptLines.map((l) => ({ name: l.name, qty: l.qty, unitPrice: l.unitPrice, total: toMoney(mul(l.qty, l.unitPrice)) })),
			subtotal: toMoney(totals.subtotal), discount: toMoney(totals.discount), total: toMoney(total),
			payments: payments.map((p) => ({ label: String(p.tender.name), amount: p.amount })), change: changeStr,
		});
		const finish = async (docNo: string | undefined, offline: boolean, changeStr: string) => {
			if (payments.some((p) => isCash(p.tender))) void openDrawer();
			void printReceipt(receiptBase(docNo, offline, changeStr));
			if (!tab) clearBasket();
			onPaid(changeStr);
		};
		const goOffline = async () => {
			if (offlineUsage(useConn.getState()) >= 1) throw new Error("The offline limit has been reached. Reconnect before selling.");
			const docNo = await nextReceiptNumber(device.terminalId, false);
			await enqueueSale({ ...payload, is_offline: true, doc_no: docNo ?? `OFF-${Date.now()}` });
			const items = await outboxItems();
			useConn.setState({ queued: items.length, oldestMs: items[0] ? Date.now() - new Date(items[0].created_at).getTime() : 0 });
			await finish(docNo, true, toMoney(change));
		};

		try {
			if (tab) {
				// F&B tabs are closed on the server, so they need a connection.
				if (!conn.online) throw new Error("Closing a tab needs a connection. Try again when the till is back online.");
				const r = await api<Row>(`/fnb/orders/${tab.orderId}/close`, { method: "POST", body: { client_txn_id: txnId, payments: payload.payments }, idempotencyKey: txnId, noRedirect: true });
				return await finish(r.data.doc_no, false, toMoney(r.data.change ?? change));
			}
			if (!conn.online) return await goOffline();
			try {
				const r = await api<Row>("/sales/sales", { method: "POST", body: payload, idempotencyKey: basket.id, noRedirect: true });
				await finish(r.data.doc_no, false, toMoney(r.data.change ?? change));
			} catch (e) {
				// A network failure or timeout never fails the sale: it goes to the outbox.
				// Resending the same client_txn_id is safe, so even if the server did get it, nothing doubles.
				if (isApiError(e) && (e.status === 0 || e.status >= 500)) {
					useConn.getState().setOnline(false);
					return await goOffline();
				}
				throw e;
			}
		} catch (e) {
			setError(isApiError(e) && e.status === 403 ? "You don't have permission for this. Ask a supervisor." : describeError(e));
		} finally {
			setBusy(false);
		}
	}

	const quick = [due.toFixed(2), "100.00", "500.00", "1000.00"].filter((v, i, a) => dec(v).gt(0) && a.indexOf(v) === i);

	return (
		<Dialog open onClose={busy ? undefined : onClose} size="xl" title="Payment" className="max-w-4xl">
			<div className="grid gap-5 md:grid-cols-2">
				<div className="space-y-4">
					<div className="rounded-xl bg-text-50 p-4">
						<p className="text-sm text-text-500">Total</p>
						<p className="text-5xl font-bold tabular-nums text-text-900">{formatMoney(total)}</p>
						<p className={`mt-1 text-lg font-semibold tabular-nums ${remaining.gt(0) ? "text-danger" : "text-brand-fg"}`}>{remaining.gt(0) ? `Remaining ${formatMoney(remaining)}` : "Fully paid"}</p>
					</div>
					<ul className="grid grid-cols-2 gap-2" aria-label="Tenders">
						{tenders.length === 0 && <li className="col-span-2 text-sm text-text-500">No tenders enabled for this location.</li>}
						{tenders.map((t) => {
							const Icon = kindIcon(String(t.kind ?? t.code));
							return <li key={String(t.id)}><Button size="lg" variant={active?.id === t.id ? "primary" : "neutral"} className="w-full" leftIcon={<Icon />} onClick={() => pick(t)} disabled={remaining.lte(0)}>{String(t.name)}</Button></li>;
						})}
					</ul>
					{active && (
						<div className="space-y-3 rounded-xl border border-text-200 p-3">
							{stored && (
								<Field label="Card or account number">
									<div className="flex gap-2"><Input className="h-12" value={accountNo} onChange={(e) => setAccountNo(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), lookup())} /><Button size="lg" variant="secondary" onClick={lookup}>Look up</Button></div>
									{account && <p className="mt-1 text-sm text-brand-fg">Balance {formatMoney(account.balance)}</p>}
								</Field>
							)}
							<Field label={`${active.name} amount`}>
								<Input autoFocus inputMode="decimal" className="h-14 text-2xl tabular-nums" value={amount} onChange={(e) => setAmount(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addPayment())} />
							</Field>
							{isCash(active) && <div className="flex flex-wrap gap-2">{quick.map((q) => <Button key={q} variant="secondary" onClick={() => setAmount(q)}>{q === due.toFixed(2) ? "Exact" : `₱${Number(q)}`}</Button>)}</div>}
							{needsRef && (
								<div className="grid gap-3 sm:grid-cols-3">
									<Field label="Reference" required><Input className="h-12" value={ref} onChange={(e) => setRef(e.target.value)} /></Field>
									{/card/i.test(String(active.kind)) && <><Field label="Last 4"><Input className="h-12" maxLength={4} inputMode="numeric" value={last4} onChange={(e) => setLast4(e.target.value.replace(/\D/g, ""))} /></Field><Field label="Auth code"><Input className="h-12" value={auth} onChange={(e) => setAuth(e.target.value)} /></Field></>}
								</div>
							)}
							<Button size="lg" className="w-full" onClick={addPayment}>Add {active.name} payment</Button>
						</div>
					)}
				</div>

				<div className="flex flex-col gap-4">
					<ul className="space-y-2" aria-label="Payments">
						{payments.length === 0 && <li className="rounded-lg border border-dashed border-text-200 p-6 text-center text-sm text-text-500">Pick a tender to start. Split payments are fine.</li>}
						{payments.map((p) => (
							<li key={p.id} className="flex items-center justify-between rounded-lg border border-text-200 px-3 py-2">
								<div><p className="font-medium">{String(p.tender.name)}</p>{p.reference && <p className="text-xs text-text-500">Ref {p.reference}</p>}</div>
								<div className="flex items-center gap-2"><span className="text-lg font-semibold tabular-nums">{formatMoney(p.amount)}</span><IconButton variant="ghost" tone="destructive" size="lg" icon={<Trash2 />} aria-label="Remove payment" onClick={() => setPayments((all) => all.filter((x) => x.id !== p.id))} /></div>
							</li>
						))}
					</ul>
					{change.gt(0) && (
						<div className="rounded-xl bg-brand-subtle p-4 text-center">
							<p className="text-sm text-text-600">Change</p>
							<p className="text-6xl font-bold tabular-nums text-brand-fg">{formatMoney(change)}</p>
							{!changeOk && <p className="mt-1 text-sm text-danger">Only cash can give change. Reduce the card or wallet amount.</p>}
						</div>
					)}
					{!conn.online && <Callout tone="warning">Offline: this sale is saved on the till and sent when the connection is back.</Callout>}
					{error && <Callout tone="danger">{error}</Callout>}
					<div className="mt-auto grid grid-cols-[1fr_2fr] gap-2">
						<Button size="xl" variant="neutral" onClick={onClose} disabled={busy}>Back</Button>
						<Button size="xl" onClick={complete} loading={busy} disabled={!canComplete}>Complete</Button>
					</div>
				</div>
			</div>
		</Dialog>
	);
}

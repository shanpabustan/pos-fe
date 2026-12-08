"use client";

import { ArrowDownToLine, ClipboardCheck, FileClock, FileText, LogOut, MonitorUp, Receipt, RefreshCw, TriangleAlert, UserRoundX } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { api, describeError } from "@/shared/api/client";
import { Gate, useSession } from "@/shared/auth/session";
import { requestOverride } from "@/shared/pos/override";
import { SaleLookup } from "./SaleLookup";
import { formatDateTime } from "@/shared/lib/format";
import { add, dec, formatMoney, mul, toMoney } from "@/shared/lib/money";
import { uuidv7 } from "@/shared/lib/uuid";
import { useConn } from "@/shared/pos/connectivity";
import { openDrawer, printReceipt } from "@/shared/pos/printing";
import { usePos, type Device, type Shift } from "@/shared/pos/store";
import { outboxItems, syncCatalog } from "@/shared/pos/sync";
import type { Row } from "@/shared/screens/types";
import { Button } from "@/shared/ui/Button";
import { Callout } from "@/shared/ui/Callout";
import { Field } from "@/shared/ui/Field";
import { Input } from "@/shared/ui/Input";
import { Select } from "@/shared/ui/Select";
import { SlideDrawer } from "@/shared/ui/SlideDrawer";
import { useAppToast } from "@/shared/ui/ToastContainer";

type View = "menu" | "cashop" | "close" | "issues" | "z" | "sale";

const DENOMS = ["1000", "500", "200", "100", "50", "20", "10", "5", "1", "0.25"];

function Tile({ icon, label, hint, onClick, disabled }: { icon: ReactNode; label: string; hint?: string; onClick: () => void; disabled?: boolean }) {
	return (
		<button type="button" disabled={disabled} onClick={onClick} className="flex min-h-16 w-full cursor-pointer items-center gap-3 rounded-xl border border-text-200 p-3 text-left transition-colors hover:border-brand/40 hover:bg-brand-subtle disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:size-5">
			<span className="flex size-10 items-center justify-center rounded-lg bg-brand-subtle text-brand-fg">{icon}</span>
			<span><span className="block text-sm font-semibold text-text-900">{label}</span>{hint && <span className="block text-xs text-text-500">{hint}</span>}</span>
		</button>
	);
}

export function ShiftMenu({ device, shift, onClose, onSynced }: { device: Device; shift: Shift; onClose: () => void; onSynced: () => void }) {
	const toast = useAppToast();
	const conn = useConn();
	const issues = usePos((s) => s.issues);
	const dismiss = usePos((s) => s.dismissIssue);
	const setShift = usePos((s) => s.setShift);
	const setCashier = usePos((s) => s.setCashier);
	const { can } = useSession();
	const [view, setView] = useState<View>("menu");
	const [busy, setBusy] = useState(false);
	const [opType, setOpType] = useState("pay_in");
	const [opAmount, setOpAmount] = useState("");
	const [opReason, setOpReason] = useState("");
	const [counts, setCounts] = useState<Record<string, string>>({});
	const [closed, setClosed] = useState<Row>();
	const [zResult, setZResult] = useState<Row>();
	const [key] = useState(uuidv7);
	const offlineNote = "Requires connection";

	const counted = DENOMS.reduce((s, d) => s.plus(mul(d, counts[d] || 0)), dec(0));

	async function run<T>(fn: () => Promise<T>, ok?: string) {
		setBusy(true);
		try {
			const r = await fn();
			if (ok) toast.success(ok);
			return r;
		} catch (e) {
			toast.error(describeError(e));
		} finally {
			setBusy(false);
		}
	}

	async function cashOp() {
		if (!/^\d*\.?\d+$/.test(opAmount) || dec(opAmount).lte(0)) return toast.error("Enter an amount above zero.");
		if (!opReason.trim()) return toast.error("A reason is required.");
		// Pay-ins and pay-outs need a supervisor when the cashier lacks the permission.
		let token: string | undefined;
		if (!can("cash.pay_in_out")) {
			const o = await requestOverride("cash.pay_in_out", "A supervisor must approve cash moving in or out of the drawer.");
			if (!o) return;
			token = o.token;
		}
		await run(async () => {
			await api(`/sales/cash-sessions/${shift.cashSessionId}/operations`, { method: "POST", body: { type: opType, amount: toMoney(opAmount), reason: opReason.trim() }, idempotencyKey: uuidv7(), overrideToken: token });
			void openDrawer();
			setOpAmount(""); setOpReason(""); setView("menu");
		}, opType === "pay_in" ? "Pay-in recorded." : "Pay-out recorded.");
	}

	async function xReading() {
		if (!conn.online) {
			// Provisional X from what is on this till.
			const items = await outboxItems();
			const gross = items.reduce((s, i) => s.plus(add(...((i.payload.lines as Row[]) ?? []).map((l) => mul(l.qty, l.unit_price)))), dec(0));
			void printReceipt({ title: "X reading", provisional: true, storeName: device.locationName, at: new Date().toISOString(), timezone: device.timezone, lines: [], subtotal: toMoney(gross), total: toMoney(gross), payments: [], extra: [{ label: "Offline sales", value: String(items.length) }] });
			return;
		}
		const r = await run(() => api<Row>(`/sales/cash-sessions/${shift.cashSessionId}/x-reading`, { method: "POST", idempotencyKey: uuidv7() }), "X reading ready.");
		if (r) void printReceipt({ title: "X reading", storeName: device.locationName, at: new Date().toISOString(), timezone: device.timezone, lines: [], subtotal: toMoney(r.data.gross_sales ?? 0), total: toMoney(r.data.net_sales ?? r.data.gross_sales ?? 0), payments: [], extra: Object.entries(r.data).filter(([, v]) => typeof v !== "object").slice(0, 12).map(([k, v]) => ({ label: k.replace(/_/g, " "), value: String(v) })) });
	}

	async function closeShift() {
		if (counted.lt(0)) return;
		const pending = (await outboxItems()).length;
		if (pending > 0) return toast.error(`${pending} sale${pending === 1 ? " is" : "s are"} still waiting to sync. Reconnect and let them send before closing.`);
		const r = await run(() => api<Row>(`/sales/cash-sessions/${shift.cashSessionId}/close`, { method: "POST", body: { counted_cash: toMoney(counted) }, idempotencyKey: key }), "Shift closed.");
		if (r) setClosed(r.data);
	}

	async function zReading() {
		const bd = new Intl.DateTimeFormat("en-CA", { timeZone: device.timezone }).format(new Date());
		const r = await run(() => api<Row>(`/sales/terminals/${device.terminalId}/z-reading`, { method: "POST", body: { business_date: bd }, idempotencyKey: uuidv7() }), "Z reading complete.");
		if (r) {
			setZResult(r.data);
			void printReceipt({ title: "Z reading", storeName: device.locationName, at: new Date().toISOString(), timezone: device.timezone, lines: [], subtotal: toMoney(r.data.gross_sales ?? 0), total: toMoney(r.data.net_sales ?? r.data.gross_sales ?? 0), payments: [], extra: Object.entries(r.data).filter(([, v]) => typeof v !== "object").slice(0, 14).map(([k, v]) => ({ label: k.replace(/_/g, " "), value: String(v) })) });
		}
	}

	async function resync() {
		await run(async () => { await syncCatalog(device.locationId); onSynced(); }, "Catalog is up to date.");
	}

	return (
		<SlideDrawer open onClose={busy ? undefined : onClose} size="md" title={{ menu: "Shift menu", cashop: "Pay-in / pay-out", close: "Close shift", issues: "Sync issues", z: "Z reading", sale: "Void or return" }[view]} description={`${device.locationName} · ${device.terminalName}`}
			footer={view !== "menu" && !closed ? <Button variant="neutral" size="lg" onClick={() => setView("menu")}>Back</Button> : undefined}>
			{view === "menu" && (
				<div className="space-y-3">
					{/* Actions the cashier can never do are not shown at all. */}
					<Gate perm="cash.pay_in_out"><Tile icon={<ArrowDownToLine />} label="Pay-in / pay-out" hint={conn.online ? "Cash into or out of the drawer" : offlineNote} onClick={() => setView("cashop")} disabled={!conn.online} /></Gate>
					<Gate anyPerm={["sales.void", "sales.refund"]}><Tile icon={<Receipt />} label="Void or return a sale" hint={conn.online ? "Find it by receipt number" : offlineNote} onClick={() => setView("sale")} disabled={!conn.online} /></Gate>
					<Gate perm="fiscal.reading"><Tile icon={<FileText />} label="X reading" hint={conn.online ? "Mid-shift report" : "Provisional, from this till only"} onClick={xReading} /></Gate>
					<Gate perm="cash.open_close"><Tile icon={<LogOut />} label="Close shift" hint={conn.online ? "Count the drawer" : offlineNote} onClick={() => setView("close")} disabled={!conn.online} /></Gate>
					<Gate perm="fiscal.reading"><Tile icon={<FileClock />} label="Z reading" hint={conn.online ? "End of day" : offlineNote} onClick={() => setView("z")} disabled={!conn.online} /></Gate>
					<Tile icon={<TriangleAlert />} label={`Sync issues (${issues.length})`} hint="Sales the server flagged, for a supervisor" onClick={() => setView("issues")} />
					<Tile icon={<RefreshCw />} label="Sync catalog now" hint={conn.online ? "Pull new products and prices" : offlineNote} onClick={resync} disabled={!conn.online || busy} />
					<Tile icon={<ClipboardCheck />} label="Send queued sales now" hint={`${conn.queued} waiting`} onClick={() => { window.dispatchEvent(new Event("online")); toast.info("Sending…"); }} disabled={!conn.queued} />
					<Tile icon={<MonitorUp />} label="Customer display" hint="Open the shopper-facing screen on the second monitor" onClick={() => window.open("/pos/customer-display", "pos-customer-display", "popup,width=1024,height=768")} />
					<Tile icon={<UserRoundX />} label="Sign out" hint="Your shift stays open for the next cashier" onClick={() => { setCashier(undefined); onClose(); }} />
					<Link href="/dashboard" className="block pt-2 text-center text-sm text-text-500 underline">Leave the POS (Back Office)</Link>
				</div>
			)}

			{view === "sale" && <SaleLookup onDone={() => { setView("menu"); }} />}

			{view === "cashop" && (
				<div className="space-y-4">
					<Field label="Type"><Select value={opType} onChange={(e) => setOpType(e.target.value)} options={[{ value: "pay_in", label: "Pay-in (cash added)" }, { value: "pay_out", label: "Pay-out (cash removed)" }]} /></Field>
					<Field label="Amount" required><Input className="h-12 text-lg tabular-nums" inputMode="decimal" value={opAmount} onChange={(e) => setOpAmount(e.target.value)} /></Field>
					<Field label="Reason" required><Input className="h-12" value={opReason} onChange={(e) => setOpReason(e.target.value)} /></Field>
					<Button size="lg" className="w-full" loading={busy} onClick={cashOp}>Record</Button>
				</div>
			)}

			{view === "close" && !closed && (
				<div className="space-y-4">
					<Callout tone="info">Count the drawer before you see what the system expects. The difference is shown after you close.</Callout>
					<ul className="grid grid-cols-2 gap-3">
						{DENOMS.map((d) => (
							<li key={d}><Field label={`₱${d} ×`}><Input className="h-12 tabular-nums" inputMode="numeric" value={counts[d] ?? ""} onChange={(e) => setCounts((c) => ({ ...c, [d]: e.target.value.replace(/\D/g, "") }))} /></Field></li>
						))}
					</ul>
					<div className="flex items-baseline justify-between rounded-xl bg-text-50 p-4"><span className="text-sm text-text-500">Counted cash</span><span className="text-3xl font-bold tabular-nums">{formatMoney(counted)}</span></div>
					<Button size="lg" tone="destructive" className="w-full" loading={busy} onClick={closeShift}>Close shift</Button>
				</div>
			)}
			{view === "close" && closed && (
				<div className="space-y-4">
					<Callout tone="success">Shift closed.</Callout>
					<dl className="space-y-2 rounded-xl border border-text-200 p-4 text-sm">
						{[["Opening float", closed.opening_float], ["Expected cash", closed.expected_cash ?? closed.expected], ["Counted cash", closed.counted_cash], ["Over / short", closed.over_short]].filter(([, v]) => v !== undefined).map(([k, v]) => (
							<div key={String(k)} className="flex justify-between"><dt className="text-text-500">{k}</dt><dd className={`font-semibold tabular-nums ${k === "Over / short" && !dec(v).isZero() ? "text-danger" : ""}`}>{formatMoney(v)}</dd></div>
						))}
					</dl>
					<Button size="lg" className="w-full" onClick={() => { setShift(undefined); onClose(); }}>Done</Button>
				</div>
			)}

			{view === "z" && (
				<div className="space-y-4">
					{zResult ? <Callout tone="success">Z reading complete and sent to the printer.</Callout> : <Callout tone="warning">A Z reading closes the trading day for this terminal. It can&apos;t be repeated for the same date.</Callout>}
					{!zResult && <Button size="lg" tone="destructive" className="w-full" loading={busy} onClick={zReading}>Run Z reading for today</Button>}
				</div>
			)}

			{view === "issues" && (
				<ul className="space-y-2">
					{issues.length === 0 && <li className="p-6 text-center text-sm text-text-500">No sync issues.</li>}
					{issues.map((i) => (
						<li key={i.id} className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm">
							<div className="flex items-start justify-between gap-2"><p className="font-medium text-amber-900">{i.docNo ?? i.clientTxnId.slice(0, 8)} · {i.kind.replace(/_/g, " ")}</p><Button size="xs" variant="neutral" onClick={() => dismiss(i.id)}>Dismiss</Button></div>
							<p className="text-amber-800">{i.message}</p><p className="text-xs text-amber-700">{formatDateTime(i.at, device.timezone)}</p>
						</li>
					))}
				</ul>
			)}
		</SlideDrawer>
	);
}

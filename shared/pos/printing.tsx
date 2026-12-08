// shared/pos/printing.tsx — receipts. In Electron the main process prints
// (ESC/POS) through window.pos.print; in a browser the same receipt is shown
// in a hidden 80 mm block and printed with the browser's print dialog.
"use client";

import { useEffect } from "react";
import { create } from "zustand";
import { formatDateTime } from "@/shared/lib/format";
import { formatMoney, formatQty } from "@/shared/lib/money";

export type Receipt = {
	title?: string;
	storeName: string;
	docNo?: string;
	at: string;
	timezone?: string;
	cashier?: string;
	offline?: boolean;
	provisional?: boolean;
	lines: { name: string; qty: string; unitPrice: string; total: string }[];
	subtotal: string;
	discount?: string;
	total: string;
	payments: { label: string; amount: string }[];
	change?: string;
	extra?: { label: string; value: string }[];
};

const useReceipt = create<{ receipt?: Receipt; set: (r?: Receipt) => void }>((set) => ({ set: (receipt) => set({ receipt }) }));

export async function printReceipt(receipt: Receipt) {
	if (typeof window === "undefined") return;
	if (window.pos?.print) return window.pos.print(receipt);
	useReceipt.getState().set(receipt);
	// Let React render the receipt block first.
	requestAnimationFrame(() => requestAnimationFrame(() => window.print()));
}

export async function openDrawer() {
	await window.pos?.drawer?.open().catch(() => undefined);
}

export function ReceiptPrint() {
	const receipt = useReceipt((s) => s.receipt);
	useEffect(() => {
		const clear = () => useReceipt.getState().set(undefined);
		window.addEventListener("afterprint", clear);
		return () => window.removeEventListener("afterprint", clear);
	}, []);
	if (!receipt) return null;
	const row = "flex justify-between gap-2";
	return (
		<div id="receipt-print" className="hidden font-mono text-[11px] leading-4 text-black">
			<p className="text-center text-sm font-bold">{receipt.storeName}</p>
			{receipt.title && <p className="text-center font-bold uppercase">{receipt.title}</p>}
			{receipt.offline && <p className="text-center">** OFFLINE SALE **</p>}
			{receipt.provisional && <p className="text-center">** PROVISIONAL **</p>}
			<p className="text-center">{formatDateTime(receipt.at, receipt.timezone)}</p>
			{receipt.docNo && <p className="text-center">Receipt {receipt.docNo}</p>}
			{receipt.cashier && <p className="text-center">Cashier: {receipt.cashier}</p>}
			<hr className="my-1 border-dashed border-black" />
			{receipt.lines.map((l, i) => (
				<div key={i} className="mb-0.5">
					<p>{l.name}</p>
					<div className={row}>
						<span>{formatQty(l.qty)} x {formatMoney(l.unitPrice)}</span>
						<span>{formatMoney(l.total)}</span>
					</div>
				</div>
			))}
			<hr className="my-1 border-dashed border-black" />
			<div className={row}><span>Subtotal</span><span>{formatMoney(receipt.subtotal)}</span></div>
			{receipt.discount && Number(receipt.discount) > 0 && <div className={row}><span>Discount</span><span>-{formatMoney(receipt.discount)}</span></div>}
			<div className={`${row} text-sm font-bold`}><span>TOTAL</span><span>{formatMoney(receipt.total)}</span></div>
			{receipt.payments.map((p, i) => <div key={i} className={row}><span>{p.label}</span><span>{formatMoney(p.amount)}</span></div>)}
			{receipt.change && <div className={`${row} font-bold`}><span>Change</span><span>{formatMoney(receipt.change)}</span></div>}
			{receipt.extra?.map((e, i) => <div key={i} className={row}><span>{e.label}</span><span>{e.value}</span></div>)}
			<p className="mt-2 text-center">Thank you!</p>
		</div>
	);
}

"use client";

import { ShoppingBasket } from "lucide-react";
import { useEffect, useState } from "react";
import { formatMoney, formatQty } from "@/shared/lib/money";
import { ChangeDue } from "@/shared/ui/pos";

type Msg =
	| { type: "idle"; store?: string }
	| { type: "basket"; store?: string; lines: { name: string; qty: string; total: string }[]; subtotal: string; discount: string; total: string }
	| { type: "change"; amount: string };

export function CustomerDisplay() {
	const [msg, setMsg] = useState<Msg>({ type: "idle" });

	useEffect(() => {
		const ch = new BroadcastChannel("pos-display");
		ch.onmessage = (e: MessageEvent<Msg>) => setMsg(e.data);
		return () => ch.close();
	}, []);

	if (msg.type === "change")
		return (
			<main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-surface p-8">
				<p className="text-3xl font-semibold text-text-700">Thank you!</p>
				<ChangeDue amount={msg.amount} className="w-full max-w-2xl" />
			</main>
		);

	if (msg.type === "idle")
		return (
			<main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-brand p-8 text-center text-white">
				<ShoppingBasket className="size-20 opacity-90" aria-hidden />
				<h1 className="text-5xl font-bold">Welcome{msg.store ? ` to ${msg.store}` : ""}</h1>
			</main>
		);

	return (
		<main className="flex min-h-dvh flex-col bg-surface">
			<ul className="min-h-0 flex-1 divide-y divide-text-100 overflow-y-auto px-8 py-4" aria-label="Your items">
				{msg.lines.map((l, i) => (
					<li key={i} className="flex items-baseline justify-between gap-4 py-3 text-2xl">
						<span>
							<span className="font-semibold tabular-nums">{formatQty(l.qty)}×</span> {l.name}
						</span>
						<span className="font-semibold tabular-nums">{formatMoney(l.total)}</span>
					</li>
				))}
			</ul>
			<div className="space-y-2 border-t border-text-200 bg-text-50 px-8 py-6">
				{Number(msg.discount) > 0 && (
					<div className="flex justify-between text-2xl text-danger">
						<span>Discount</span>
						<span className="tabular-nums">-{formatMoney(msg.discount)}</span>
					</div>
				)}
				<div className="flex items-baseline justify-between">
					<span className="text-3xl font-semibold">Total</span>
					<span className="text-7xl font-bold tabular-nums text-brand-fg">{formatMoney(msg.total)}</span>
				</div>
			</div>
		</main>
	);
}

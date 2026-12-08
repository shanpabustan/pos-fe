// shared/pos/store.ts — POS client state (zustand, persisted per device):
// the paired terminal, the open shift, the current and held baskets, and the
// sync issues a supervisor must review. The basket is persisted so a reload
// or crash never loses a half-rung sale.
"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { dec, mul, sub, toMoney } from "@/shared/lib/money";
import { uuidv7 } from "@/shared/lib/uuid";

export type Device = {
	terminalId: string;
	terminalName: string;
	locationId: string;
	locationName: string;
	timezone?: string;
	currency?: string;
	modules?: string[];
	tenantName?: string;
};

/** Who is signed in at the till. `offline` means they signed in from the local roster. */
export type Cashier = { membershipId: string; name: string; employeeCode?: string; permissions: string[]; offline: boolean };
export type Shift = { cashSessionId: string; openedAt: string; openingFloat: string };

export type BasketLine = {
	key: string;
	variantId: string;
	productId?: string;
	name: string;
	sku?: string;
	qty: string;
	unitPrice: string;
	uomId?: string;
	weighed?: boolean;
	ageMin?: number | null;
	priceOverridden?: boolean;
	approvedBy?: string;
	note?: string;
};

export type BasketDiscount = {
	typeId: string;
	name: string;
	kind: "percent" | "amount";
	value: string;
	/** Supervisor who approved it (membership id), when a cashier couldn't. */
	approvedBy?: string;
	/** Captured SC/PWD data: ID number and name. */
	captured?: { id_number: string; name: string };
};

export type Basket = {
	/** Generated when the basket starts; becomes the sale's client_txn_id, so a resend is always safe. */
	id: string;
	lines: BasketLine[];
	discounts: BasketDiscount[];
	customer?: { id: string; name: string };
	createdAt: string;
};

export type SyncIssue = { id: string; clientTxnId: string; docNo?: string; kind: string; message: string; at: string };

const newBasket = (): Basket => ({ id: uuidv7(), lines: [], discounts: [], createdAt: new Date().toISOString() });

export function basketTotals(b: Basket) {
	const subtotal = b.lines.reduce((s, l) => s.plus(mul(l.qty, l.unitPrice)), dec(0));
	let discount = dec(0);
	for (const d of b.discounts) discount = discount.plus(d.kind === "percent" ? subtotal.times(dec(d.value)).div(100) : dec(d.value));
	if (discount.greaterThan(subtotal)) discount = subtotal;
	return { subtotal, discount, total: sub(subtotal, discount), count: b.lines.length };
}
export const money = (v: ReturnType<typeof dec>) => toMoney(v);

type PosState = {
	device?: Device;
	cashier?: Cashier;
	shift?: Shift;
	basket: Basket;
	held: Basket[];
	issues: SyncIssue[];
	setDevice: (d?: Device) => void;
	setCashier: (c?: Cashier) => void;
	setShift: (s?: Shift) => void;
	patchBasket: (fn: (b: Basket) => Basket) => void;
	clearBasket: () => void;
	hold: () => void;
	recall: (id: string) => void;
	addIssues: (i: SyncIssue[]) => void;
	dismissIssue: (id: string) => void;
	reset: () => void;
};

export const usePos = create<PosState>()(
	persist(
		(set, get) => ({
			device: undefined,
			shift: undefined,
			basket: newBasket(),
			held: [],
			issues: [],
			setDevice: (device) => set({ device, ...(device ? {} : { cashier: undefined, shift: undefined }) }),
			// The cash session belongs to the till, not the cashier: signing out keeps it.
			setCashier: (cashier) => set({ cashier }),
			setShift: (shift) => set({ shift }),
			patchBasket: (fn) => set({ basket: fn(get().basket) }),
			clearBasket: () => set({ basket: newBasket() }),
			hold: () => {
				const b = get().basket;
				if (!b.lines.length) return;
				set({ held: [...get().held, b], basket: newBasket() });
			},
			recall: (id) => {
				const { held, basket } = get();
				const target = held.find((h) => h.id === id);
				if (!target) return;
				// Park the current basket if it has items, so nothing is lost.
				set({ held: [...held.filter((h) => h.id !== id), ...(basket.lines.length ? [basket] : [])], basket: target });
			},
			addIssues: (issues) => set({ issues: [...get().issues, ...issues].slice(-200) }),
			dismissIssue: (id) => set({ issues: get().issues.filter((i) => i.id !== id) }),
			reset: () => set({ device: undefined, cashier: undefined, shift: undefined, basket: newBasket(), held: [], issues: [] }),
		}),
		{ name: "pos-state", version: 1 },
	),
);

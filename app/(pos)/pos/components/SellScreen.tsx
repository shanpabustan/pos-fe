"use client";

import { Clock, CloudOff, Lock, Menu, Minus, Pause, Percent, Pencil, Plus, ScanBarcode, ShoppingBasket, Store, Trash2, UserRound, UtensilsCrossed } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/shared/api/client";
import { useApiList } from "@/shared/api/hooks";
import { useSession, userDisplayName } from "@/shared/auth/session";
import { getOfflineStore } from "@/shared/offline/store";
import { add, dec, formatMoney, formatQty, mul, toMoney, toQty } from "@/shared/lib/money";
import { uuidv7 } from "@/shared/lib/uuid";
import { offlineUsage, useConn } from "@/shared/pos/connectivity";
import { beep } from "@/shared/pos/feedback";
import { requestOverride, type Override } from "@/shared/pos/override";
import { basketTotals, usePos, type BasketDiscount, type BasketLine, type Device, type Shift } from "@/shared/pos/store";
import type { CatalogItem } from "@/shared/pos/useCatalog";
import { useCatalog } from "@/shared/pos/useCatalog";
import type { Row } from "@/shared/screens/types";
import { Button, IconButton } from "@/shared/ui/Button";
import { Callout } from "@/shared/ui/Callout";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { Dialog } from "@/shared/ui/Dialog";
import { EmptyState } from "@/shared/ui/EmptyState";
import { Field } from "@/shared/ui/Field";
import { Input } from "@/shared/ui/Input";
import { SearchInput } from "@/shared/ui/SearchInput";
import { Tabs } from "@/shared/ui/Tabs";
import { useAppToast } from "@/shared/ui/ToastContainer";
import { ChangeDue, ProductTile, SyncStatusPill } from "@/shared/ui/pos";
import { FloorMode } from "./FloorMode";
import { PaymentSheet } from "./PaymentSheet";
import { ShiftMenu } from "./ShiftMenu";

function SyncPill() {
	const c = useConn();
	return <SyncStatusPill online={c.online} syncing={c.syncing} queued={c.queued} oldestMinutes={Math.floor(c.oldestMs / 60000)} urgent={offlineUsage(c) >= 0.75} />;
}

export function SellScreen({ device, shift }: { device: Device; shift: Shift }) {
	const toast = useAppToast();
	const { me, can, hasModule } = useSession();
	const basket = usePos((s) => s.basket);
	const held = usePos((s) => s.held);
	const patch = usePos((s) => s.patchBasket);
	const hold = usePos((s) => s.hold);
	const clearBasket = usePos((s) => s.clearBasket);
	const recall = usePos((s) => s.recall);
	const issues = usePos((s) => s.issues);
	const conn = useConn();
	const [version, setVersion] = useState(0);
	const catalog = useCatalog(version);
	const [query, setQuery] = useState("");
	const [category, setCategory] = useState("all");
	const [payOpen, setPayOpen] = useState(false);
	const [menuOpen, setMenuOpen] = useState(false);
	const [customerOpen, setCustomerOpen] = useState(false);
	const [discountOpen, setDiscountOpen] = useState(false);
	const [heldOpen, setHeldOpen] = useState(false);
	const [weighFor, setWeighFor] = useState<CatalogItem>();
	const [ageFor, setAgeFor] = useState<{ item: CatalogItem; qty: string }>();
	const [overrideLine, setOverrideLine] = useState<BasketLine>();
	const [change, setChange] = useState<string>();
	const [mode, setMode] = useState<"retail" | "floor">("retail");
	const [cartOpen, setCartOpen] = useState(false);
	const [removing, setRemoving] = useState<BasketLine>();
	const [clearOpen, setClearOpen] = useState(false);
	const [approver, setApprover] = useState<Override>();
	const [quoted, setQuoted] = useState<string>();
	const scanInput = useRef<HTMLInputElement>(null);

	const totals = useMemo(() => basketTotals(basket), [basket]);
	const usage = offlineUsage(conn);
	const salesBlocked = !conn.online && usage >= 1;
	const payable = quoted ?? totals.total.toFixed(2);

	// Authoritative total from the server when online (debounced). Offline: local price rules.
	const quoteKey = JSON.stringify([basket.lines.map((l) => [l.variantId, l.qty, l.unitPrice]), basket.discounts.map((d) => [d.typeId, d.value])]);
	useEffect(() => {
		// eslint-disable-next-line react-hooks/set-state-in-effect
		setQuoted(undefined);
		if (!conn.online || basket.lines.length === 0) return;
		const t = setTimeout(async () => {
			try {
				const r = await api<Row>("/pricing/quote", { method: "POST", noRedirect: true, body: { location_id: device.locationId, lines: basket.lines.map((l) => ({ variant_id: l.variantId, uom_id: l.uomId, qty: toQty(l.qty) })), discounts: basket.discounts.map((d) => ({ discount_type_id: d.typeId })) } });
				if (r.data?.total !== undefined && /^-?\d*\.?\d+$/.test(String(r.data.total))) setQuoted(toMoney(r.data.total));
			} catch {
				/* keep local totals */
			}
		}, 450);
		return () => clearTimeout(t);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [quoteKey, conn.online, device.locationId]);

	/* ── adding items ─────────────────────────────────────────────────── */
	const commit = useCallback(
		(item: CatalogItem, qty: string) => {
			patch((b) => {
				const existing = !item.weighed ? b.lines.find((l) => l.variantId === item.variantId && !l.priceOverridden && !l.note) : undefined;
				if (existing) return { ...b, lines: b.lines.map((l) => (l === existing ? { ...l, qty: toQty(add(l.qty, qty)).replace(/\.?0+$/, "") } : l)) };
				const line: BasketLine = { key: uuidv7(), variantId: item.variantId, productId: item.productId, name: item.name, sku: item.sku, qty: item.weighed ? toQty(qty) : qty, unitPrice: item.price!, uomId: item.uomId, weighed: item.weighed, ageMin: item.ageMin };
				return { ...b, lines: [...b.lines, line] };
			});
			beep("ok");
		},
		[patch],
	);

	const request = useCallback(
		(item: CatalogItem, qty = "1") => {
			setChange(undefined);
			if (!item.price) {
				beep("error");
				return toast.error(`${item.name} has no price. Ask a manager to add one.`);
			}
			if (item.ageMin) return setAgeFor({ item, qty });
			if (item.weighed) return setWeighFor(item);
			commit(item, qty);
		},
		[commit, toast],
	);

	const scan = useCallback(
		async (raw: string) => {
			const code = raw.trim();
			if (!code) return;
			const local = catalog.findByCode(code);
			if (local) return request(local);
			if (conn.online) {
				try {
					const r = await api<Row>(`/catalog/scan/${encodeURIComponent(code)}`, { query: { location_id: device.locationId }, noRedirect: true });
					const d = r.data;
					const v = d.variant ?? d;
					const p = d.product ?? {};
					return request({ variantId: String(v.id ?? v.variant_id), productId: String(p.id ?? v.product_id ?? ""), name: [p.name ?? v.name, v.label].filter(Boolean).join(" · "), sku: v.sku, price: d.price?.price ?? d.price ?? v.price, uomId: d.price?.uom_id ?? p.base_uom_id, weighed: Boolean(p.is_weighed), ageMin: p.age_restricted_min ?? null, allowPriceOverride: Boolean(p.allow_price_override) });
				} catch {
					/* fall through to not found */
				}
			}
			beep("notfound");
			toast.error(`Barcode ${code} not found.`);
		},
		[catalog, conn.online, device.locationId, request, toast],
	);

	// Cashiers without the permission ask a supervisor: PIN on this till, token kept for this one action.
	const openDiscount = useCallback(async () => {
		if (can("sales.discount_manual")) {
			setApprover(undefined);
			return setDiscountOpen(true);
		}
		const o = await requestOverride("sales.discount_manual", "A supervisor must approve a discount.");
		if (o) {
			setApprover(o);
			setDiscountOpen(true);
		}
	}, [can]);
	const askPriceOverride = async (l: BasketLine) => {
		if (can("sales.price_override")) return setOverrideLine(l);
		const o = await requestOverride("sales.price_override", `A supervisor must approve a new price for ${l.name}.`);
		if (o) {
			setApprover(o);
			setOverrideLine(l);
		}
	};

	// Scanner in HID keyboard mode: fast keystrokes ending in Enter, anywhere on screen.
	useEffect(() => {
		let buf = "";
		let last = 0;
		const onKey = (e: KeyboardEvent) => {
			const target = e.target as HTMLElement;
			const typing = target.matches("input, textarea, select, [contenteditable]");
			if (e.key === "F2") { e.preventDefault(); if (basket.lines.length) setPayOpen(true); return; }
			if (e.key === "F3") { e.preventDefault(); hold(); return; }
			if (e.key === "F4") { e.preventDefault(); setCustomerOpen(true); return; }
			if (e.key === "F5") { e.preventDefault(); void openDiscount(); return; }
			if (typing) return;
			const now = Date.now();
			if (now - last > 60) buf = "";
			last = now;
			if (e.key === "Enter") {
				if (buf.length >= 4) { e.preventDefault(); void scan(buf); }
				buf = "";
			} else if (e.key.length === 1) buf += e.key;
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [basket.lines.length, hold, scan, openDiscount]);

	/* ── grid ──────────────────────────────────────────────────────────── */
	const shown = useMemo(() => {
		const q = query.trim().toLowerCase();
		return catalog.items.filter((i) => (category === "all" || i.categoryId === category) && (!q || i.name.toLowerCase().includes(q) || i.sku?.toLowerCase().includes(q))).slice(0, 80);
	}, [catalog.items, query, category]);

	// Mirror the basket to the customer display (second window / second monitor).
	useEffect(() => {
		const ch = new BroadcastChannel("pos-display");
		ch.postMessage(change !== undefined ? { type: "change", amount: change } : basket.lines.length === 0 ? { type: "idle", store: device.locationName } : { type: "basket", store: device.locationName, lines: basket.lines.map((l) => ({ name: l.name, qty: l.qty, total: toMoney(mul(l.qty, l.unitPrice)) })), subtotal: toMoney(totals.subtotal), discount: toMoney(totals.discount), total: payable });
		ch.close();
	}, [basket.lines, totals, payable, change, device.locationName]);

	const canPrice = can("sales.price_override");
	const cashierName = userDisplayName(me);
	const setQty = (l: BasketLine, qty: string) => patch((b) => ({ ...b, lines: qty === "" || dec(qty).lte(0) ? b.lines.filter((x) => x.key !== l.key) : b.lines.map((x) => (x.key === l.key ? { ...x, qty } : x)) }));

	if (mode === "floor") return <FloorMode device={device} shift={shift} catalog={catalog} onBack={() => setMode("retail")} />;

	const itemCount = basket.lines.length;
	const canDiscount = can("sales.discount_manual");
	const since = new Date(shift.openedAt).toLocaleTimeString("en-PH", { hour: "2-digit", minute: "2-digit" });

	// The basket is one panel, shown beside the products on a wide screen and as a sheet on a small one.
	const cart = (
		<div className="flex h-full min-h-0 flex-col">
			<div className="flex items-center gap-2 border-b border-text-100 px-4 py-3">
				<h2 className="flex items-center gap-2 text-base font-semibold text-text-900"><ShoppingBasket className="size-5 text-brand-fg" aria-hidden /> Basket {itemCount > 0 && <span className="rounded-full bg-brand-subtle px-2 py-0.5 text-xs font-semibold tabular-nums text-brand-fg">{itemCount}</span>}</h2>
				<div className="ml-auto flex items-center gap-1.5">
					{held.length > 0 && <Button size="sm" variant="secondary" onClick={() => setHeldOpen(true)}>Held ({held.length})</Button>}
					{itemCount > 0 && <Button size="sm" variant="ghost" tone="destructive" onClick={() => setClearOpen(true)}>Clear</Button>}
				</div>
			</div>
			<button type="button" onClick={() => setCustomerOpen(true)} className="mx-4 mt-3 flex h-12 cursor-pointer items-center gap-3 rounded-xl border border-dashed border-text-300 px-3 text-left text-sm text-text-600 transition-colors hover:border-brand hover:bg-brand-subtle focus-visible:outline-2 focus-visible:outline-brand">
				<UserRound className="size-4 shrink-0" aria-hidden />
				<span className="min-w-0 flex-1 truncate">{basket.customer ? <span className="font-medium text-text-900">{basket.customer.name}</span> : "Add a customer"}</span>
				<kbd className="rounded border border-text-200 px-1.5 text-xs">F4</kbd>
			</button>
			<ul className="mt-2 min-h-0 flex-1 divide-y divide-text-100 overflow-y-auto">
				{itemCount === 0 && (
					<li className="flex flex-col items-center gap-2 px-6 py-12 text-center text-sm text-text-500">
						<ScanBarcode className="size-8 text-text-300" aria-hidden />
						Scan an item or tap one to start the sale.
					</li>
				)}
				{basket.lines.map((l) => {
					const priceOk = catalog.byVariant.get(l.variantId)?.allowPriceOverride;
					return (
						<li key={l.key} className="space-y-2 px-4 py-3">
							<div className="flex items-start justify-between gap-3">
								<p className="text-sm font-medium leading-snug text-text-900">{l.name}</p>
								<p className="shrink-0 text-base font-semibold tabular-nums text-text-900">{formatMoney(mul(l.qty, l.unitPrice))}</p>
							</div>
							<div className="flex items-center gap-2">
								{l.weighed ? <span className="rounded-lg bg-text-50 px-3 py-2 text-sm font-medium tabular-nums text-text-700">{formatQty(l.qty, true)} kg</span> : (
									<div className="flex items-center rounded-xl border border-text-200">
										<IconButton size="lg" variant="ghost" icon={<Minus />} aria-label={`Less ${l.name}`} onClick={() => setQty(l, toQty(dec(l.qty).minus(1)).replace(/\.?0+$/, ""))} />
										<span className="w-10 text-center text-lg font-semibold tabular-nums" aria-label="Quantity">{formatQty(l.qty)}</span>
										<IconButton size="lg" variant="ghost" icon={<Plus />} aria-label={`More ${l.name}`} onClick={() => setQty(l, toQty(dec(l.qty).plus(1)).replace(/\.?0+$/, ""))} />
									</div>
								)}
								<span className="text-xs text-text-500">@ {formatMoney(l.unitPrice)}{l.priceOverridden && " · changed"}</span>
								<span className="ml-auto flex gap-1">
									{/* Hidden unless allowed. Without the permission there is a separate, clearly labelled request. */}
									{priceOk && (canPrice
										? <IconButton size="lg" variant="ghost" icon={<Pencil />} aria-label={`Change price of ${l.name}`} onClick={() => setOverrideLine(l)} />
										: <IconButton size="lg" variant="ghost" icon={<Lock />} aria-label={`Ask a supervisor to change the price of ${l.name}`} onClick={() => void askPriceOverride(l)} />)}
									<IconButton size="lg" variant="ghost" tone="destructive" icon={<Trash2 />} aria-label={`Remove ${l.name}`} onClick={() => setRemoving(l)} />
								</span>
							</div>
						</li>
					);
				})}
			</ul>
			<div className="space-y-3 border-t border-text-200 bg-surface p-4">
				<dl className="space-y-1 text-sm">
					<div className="flex justify-between"><dt className="text-text-500">Subtotal</dt><dd className="tabular-nums text-text-800">{formatMoney(totals.subtotal)}</dd></div>
					{basket.discounts.map((d) => (
						<div key={d.typeId} className="flex items-center justify-between text-danger"><dt>{d.name}{d.captured ? ` · ${d.captured.id_number}` : ""}</dt><dd><button type="button" className="cursor-pointer text-xs underline" onClick={() => patch((b) => ({ ...b, discounts: b.discounts.filter((x) => x.typeId !== d.typeId) }))}>remove</button></dd></div>
					))}
					{totals.discount.gt(0) && <div className="flex justify-between text-danger"><dt>Discount</dt><dd className="tabular-nums">-{formatMoney(totals.discount)}</dd></div>}
				</dl>
				<div className="flex items-baseline justify-between rounded-xl bg-text-50 px-4 py-3">
					<span className="text-sm font-semibold uppercase tracking-wide text-text-600">Total</span>
					<span className="text-4xl font-bold tabular-nums tracking-tight text-text-900" aria-live="polite">{formatMoney(payable)}</span>
				</div>
				<div className="grid grid-cols-2 gap-2">
					<Button size="lg" variant="neutral" leftIcon={<Pause />} disabled={!itemCount} onClick={hold}>Hold <kbd className="ml-1 text-xs opacity-60">F3</kbd></Button>
					<Button size="lg" variant="neutral" leftIcon={canDiscount ? <Percent /> : <Lock />} disabled={!itemCount} onClick={() => void openDiscount()}>{canDiscount ? "Discount" : "Request discount"}</Button>
				</div>
				{salesBlocked && <Callout tone="danger">Offline limit reached ({conn.maxHours} h). Reconnect to keep selling, or call a manager.</Callout>}
				{!salesBlocked && !conn.online && usage >= 0.75 && <Callout tone="warning">Offline for a long time. New sales will be blocked at {conn.maxHours} h.</Callout>}
				<Button size="xl" className="h-[72px] w-full text-2xl" disabled={!itemCount || salesBlocked} onClick={() => { setCartOpen(false); setPayOpen(true); }}>Pay {formatMoney(payable)} <kbd className="ml-2 hidden text-sm opacity-70 sm:inline">F2</kbd></Button>
			</div>
		</div>
	);

	return (
		<div className="flex h-dvh flex-col bg-canvas">
			{/* Top bar: branch, register, cashier, shift, connection */}
			<header className="flex items-center gap-3 border-b border-text-200 bg-surface px-3 py-2 sm:px-4">
				<span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand text-white"><Store className="size-5" aria-hidden /></span>
				<div className="min-w-0 leading-tight">
					<p className="truncate text-sm font-semibold text-text-900">{device.locationName}</p>
					<p className="truncate text-xs text-text-500">{device.terminalName} · {cashierName}</p>
				</div>
				<span className="hidden items-center gap-1.5 rounded-full bg-green-50 px-3 py-1 text-xs font-medium text-green-800 md:inline-flex"><Clock className="size-3.5" aria-hidden /> Shift open since {since}</span>
				<div className="ml-auto flex items-center gap-2">
					<SyncPill />
					{issues.length > 0 && <button type="button" onClick={() => setMenuOpen(true)} className="hidden cursor-pointer rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800 sm:inline">{issues.length} sync {issues.length === 1 ? "issue" : "issues"}</button>}
					{hasModule("fnb") && can("fnb.serve") && <Button size="lg" variant="secondary" leftIcon={<UtensilsCrossed />} onClick={() => setMode("floor")}><span className="hidden sm:inline">Tables</span></Button>}
					<IconButton size="lg" variant="neutral" icon={<Menu />} aria-label="Shift menu" onClick={() => setMenuOpen(true)} />
				</div>
			</header>
			{!conn.online && (
				<div role="status" className="flex items-center gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900">
					<CloudOff className="size-4 shrink-0" aria-hidden />
					<span>You&apos;re offline. Sales keep working and are sent automatically when the connection is back{conn.queued ? ` (${conn.queued} waiting)` : ""}.</span>
				</div>
			)}

			<div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,1fr)_24rem] xl:grid-cols-[minmax(0,1fr)_26rem]">
				{/* Products: scan first */}
				<section aria-label="Products" className="flex min-h-0 flex-col gap-3 p-3 sm:p-4">
					<form className="shrink-0" onSubmit={(e) => { e.preventDefault(); const q = query.trim(); const exact = catalog.findByCode(q); if (exact) { request(exact); setQuery(""); } else if (/^\d{6,}$/.test(q)) { void scan(q); setQuery(""); } }}>
						<SearchInput ref={scanInput} autoFocus className="h-12 w-full" placeholder="Scan a barcode or search by name or SKU" aria-label="Search or scan" value={query} onValueChange={setQuery} />
					</form>
					{catalog.categories.length > 0 && (
						<div className="-mx-1 shrink-0 overflow-x-auto px-1">
							<Tabs variant="track" aria-label="Categories" value={category} onValueChange={setCategory} items={[{ value: "all", label: "All" }, ...catalog.categories.filter((c) => catalog.items.some((i) => i.categoryId === c.id)).map((c) => ({ value: c.id, label: c.name }))]} />
						</div>
					)}
					<div className="min-h-0 flex-1 overflow-y-auto pb-2">
						{catalog.loading ? (
							<ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4" aria-busy>{Array.from({ length: 8 }, (_, i) => <li key={i} className="h-32 animate-pulse rounded-xl bg-text-100" />)}</ul>
						) : shown.length === 0 ? (
							<EmptyState icon={ScanBarcode} title={catalog.items.length === 0 ? "No items in the local catalog" : "No items match"} description={catalog.items.length === 0 ? "Open the shift menu and run Sync catalog." : "Try another search or category."} />
						) : (
							<ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
								{shown.map((i) => (
									<li key={i.variantId}>
										<ProductTile name={i.name} price={i.price} unit={i.weighed ? "kg" : undefined} onClick={() => request(i)} />
									</li>
								))}
							</ul>
						)}
					</div>
					<p className="hidden shrink-0 flex-wrap gap-x-5 gap-y-1 text-xs text-text-500 lg:flex" aria-label="Keyboard shortcuts">
						{[["F2", "Pay"], ["F3", "Hold"], ["F4", "Customer"], ["F5", "Discount"]].map(([k, l]) => <span key={k}><kbd className="rounded border border-text-200 bg-surface px-1.5 font-medium text-text-700">{k}</kbd> {l}</span>)}
					</p>
				</section>

				{/* Basket beside the products on a wide screen */}
				<aside aria-label="Basket" className="hidden min-h-0 border-l border-text-200 bg-surface lg:block">{cart}</aside>
			</div>

			{/* Small screens: a sticky summary that opens the basket as a sheet */}
			<div className="shrink-0 border-t border-text-200 bg-surface p-3 lg:hidden">
				<Button size="xl" className="w-full justify-between" disabled={!itemCount} onClick={() => setCartOpen(true)}>
					<span>{itemCount} {itemCount === 1 ? "item" : "items"}</span>
					<span className="tabular-nums">{formatMoney(payable)} · Review</span>
				</Button>
			</div>
			<Dialog open={cartOpen} onClose={() => setCartOpen(false)} size="md" title="Basket" className="max-h-[92dvh]">
				<div className="-m-2 h-[70dvh]">{cart}</div>
			</Dialog>

			{payOpen && <PaymentSheet device={device} shift={shift} total={payable} onClose={() => setPayOpen(false)} onPaid={(c) => { setPayOpen(false); setChange(c); scanInput.current?.focus(); }} />}
			{menuOpen && <ShiftMenu device={device} shift={shift} onClose={() => setMenuOpen(false)} onSynced={() => setVersion((v) => v + 1)} />}

			{change !== undefined && (
				<Dialog open size="sm" onClose={() => setChange(undefined)} title="Sale complete" footer={<Button size="lg" onClick={() => setChange(undefined)}>Next sale</Button>}>
					<ChangeDue amount={change} />
				</Dialog>
			)}

			<CustomerDialog open={customerOpen} onClose={() => setCustomerOpen(false)} online={conn.online} current={basket.customer} onPick={(c) => { patch((b) => ({ ...b, customer: c })); setCustomerOpen(false); }} />
			<DiscountDialog open={discountOpen} onClose={() => setDiscountOpen(false)} onApply={(d) => { patch((b) => ({ ...b, discounts: [...b.discounts.filter((x) => x.typeId !== d.typeId), { ...d, approvedBy: approver?.membershipId }] })); setDiscountOpen(false); setApprover(undefined); }} />

			<Dialog open={heldOpen} onClose={() => setHeldOpen(false)} size="sm" title="Held baskets">
				<ul className="space-y-2">
					{held.map((h) => (
						<li key={h.id} className="flex items-center justify-between gap-3 rounded-lg border border-text-200 p-3">
							<div><p className="text-sm font-medium">{h.lines.length} items · {formatMoney(basketTotals(h).total)}</p><p className="text-xs text-text-500">{h.customer?.name ?? "No customer"} · {new Date(h.createdAt).toLocaleTimeString("en-PH", { hour: "2-digit", minute: "2-digit" })}</p></div>
							<Button size="sm" onClick={() => { recall(h.id); setHeldOpen(false); }}>Recall</Button>
						</li>
					))}
				</ul>
			</Dialog>

			<WeighDialog item={weighFor} onClose={() => setWeighFor(undefined)} onConfirm={(qty) => { commit(weighFor!, qty); setWeighFor(undefined); }} />
			<ConfirmDialog open={!!ageFor} onCancel={() => setAgeFor(undefined)} tone="warning" title="Verify customer age" description={`${ageFor?.item.name} is restricted to customers aged ${ageFor?.item.ageMin} and over. Check their ID before continuing.`} confirmLabel="Age verified" onConfirm={() => { const a = ageFor!; setAgeFor(undefined); if (a.item.weighed) setWeighFor(a.item); else commit(a.item, a.qty); }} />
			<OverrideDialog line={overrideLine} onClose={() => setOverrideLine(undefined)} onConfirm={(price) => { patch((b) => ({ ...b, lines: b.lines.map((x) => (x.key === overrideLine!.key ? { ...x, unitPrice: price, priceOverridden: true, approvedBy: approver?.membershipId } : x)) })); setOverrideLine(undefined); setApprover(undefined); }} />

			{/* Destructive actions ask first */}
			<ConfirmDialog open={!!removing} onCancel={() => setRemoving(undefined)} tone="danger" title="Remove this item?" description={removing?.name} confirmLabel="Remove" onConfirm={() => { setQty(removing!, ""); setRemoving(undefined); }} />
			<ConfirmDialog open={clearOpen} onCancel={() => setClearOpen(false)} tone="danger" title="Clear the whole basket?" description={`${itemCount} ${itemCount === 1 ? "item" : "items"} will be removed. To keep it for later, use Hold instead.`} confirmLabel="Clear basket" onConfirm={() => { clearBasket(); setClearOpen(false); }} />
		</div>
	);
}

function CustomerDialog({ open, onClose, online, current, onPick }: { open: boolean; onClose: () => void; online: boolean; current?: { id: string; name: string }; onPick: (c?: { id: string; name: string }) => void }) {
	const [q, setQ] = useState("");
	const res = useApiList("/crm/customers", { q, limit: 8 }, { enabled: open && online && q.trim().length >= 2 });
	return (
		<Dialog open={open} onClose={onClose} size="sm" title="Customer" description="Attach a customer for points, store credit and their name on the receipt." footer={current ? <Button variant="neutral" onClick={() => onPick(undefined)}>Remove {current.name}</Button> : undefined}>
			{!online ? <Callout tone="warning">Customer search needs a connection.</Callout> : (
				<div className="space-y-3">
					<SearchInput autoFocus className="h-12 w-full" placeholder="Name or phone" aria-label="Search customers" value={q} onValueChange={setQ} />
					<ul className="space-y-1">
						{(res.data?.items ?? []).map((c) => <li key={String(c.id)}><button type="button" className="w-full cursor-pointer rounded-lg px-3 py-3 text-left hover:bg-brand-subtle" onClick={() => onPick({ id: String(c.id), name: String(c.name ?? c.full_name ?? c.code) })}><span className="font-medium">{c.name ?? c.full_name}</span> <span className="text-sm text-text-500">{c.phone}</span></button></li>)}
					</ul>
				</div>
			)}
		</Dialog>
	);
}

function DiscountDialog({ open, onClose, onApply }: { open: boolean; onClose: () => void; onApply: (d: BasketDiscount) => void }) {
	const [types, setTypes] = useState<Row[]>([]);
	const [pick, setPick] = useState<Row>();
	const [idNo, setIdNo] = useState("");
	const [name, setName] = useState("");
	useEffect(() => {
		// eslint-disable-next-line react-hooks/set-state-in-effect
		if (open) { setPick(undefined); setIdNo(""); setName(""); void getOfflineStore().getAll<Row>("discount_types").then(setTypes); }
	}, [open]);
	const needsId = pick && (pick.requires_id || /sc|pwd|senior/i.test(String(pick.code)));
	return (
		<Dialog open={open} onClose={onClose} size="sm" title="Discount" footer={pick ? <Button size="lg" disabled={!!needsId && (!idNo.trim() || !name.trim())} onClick={() => onApply({ typeId: String(pick.id), name: String(pick.name), kind: pick.kind === "amount" ? "amount" : "percent", value: String(pick.rate ?? pick.value ?? pick.percent ?? "0"), captured: needsId ? { id_number: idNo.trim(), name: name.trim() } : undefined })}>Apply</Button> : undefined}>
			{types.length === 0 ? <p className="text-sm text-text-500">No discount types are set up for this location.</p> : (
				<div className="space-y-3">
					<ul className="grid grid-cols-2 gap-2">
						{types.map((t) => <li key={String(t.id)}><Button size="lg" className="w-full" variant={pick?.id === t.id ? "primary" : "neutral"} onClick={() => setPick(t)}>{String(t.name)}</Button></li>)}
					</ul>
					{needsId && (
						<div className="space-y-3 rounded-lg bg-text-50 p-3">
							<Field label="ID number" required><Input value={idNo} onChange={(e) => setIdNo(e.target.value)} className="h-12" /></Field>
							<Field label="Name on the ID" required><Input value={name} onChange={(e) => setName(e.target.value)} className="h-12" /></Field>
						</div>
					)}
				</div>
			)}
		</Dialog>
	);
}

function WeighDialog({ item, onClose, onConfirm }: { item?: CatalogItem; onClose: () => void; onConfirm: (qty: string) => void }) {
	const [qty, setQty] = useState("");
	const [err, setErr] = useState<string>();
	useEffect(() => { // eslint-disable-next-line react-hooks/set-state-in-effect
		setQty(""); setErr(undefined); }, [item]);
	const read = async () => { try { setQty(await window.pos!.scale!.read()); } catch { setErr("Couldn't read the scale. Type the weight instead."); } };
	return (
		<Dialog open={!!item} onClose={onClose} size="sm" title={item?.name} description="Weight in kg (3 decimals)." footer={<Button size="lg" onClick={() => (/^\d*\.?\d+$/.test(qty) && dec(qty).gt(0) ? onConfirm(qty) : setErr("Enter a weight above zero."))}>Add</Button>}>
			<div className="space-y-3">
				<Field label="Weight (kg)" error={err}><Input autoFocus inputMode="decimal" className="h-14 text-2xl tabular-nums" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="0.000" onKeyDown={(e) => e.key === "Enter" && (/^\d*\.?\d+$/.test(qty) ? onConfirm(qty) : setErr("Enter a weight above zero."))} /></Field>
				{typeof window !== "undefined" && window.pos?.scale && <Button variant="secondary" onClick={read}>Read from scale</Button>}
			</div>
		</Dialog>
	);
}

function OverrideDialog({ line, onClose, onConfirm }: { line?: BasketLine; onClose: () => void; onConfirm: (price: string) => void }) {
	const [price, setPrice] = useState("");
	useEffect(() => { // eslint-disable-next-line react-hooks/set-state-in-effect
		setPrice(line?.unitPrice ?? ""); }, [line]);
	return (
		<Dialog open={!!line} onClose={onClose} size="sm" title="Override price" description={line?.name} footer={<Button size="lg" disabled={!/^\d*\.?\d+$/.test(price)} onClick={() => onConfirm(toMoney(price))}>Set price</Button>}>
			<Field label="New unit price"><Input autoFocus inputMode="decimal" className="h-14 text-2xl tabular-nums" value={price} onChange={(e) => setPrice(e.target.value)} /></Field>
		</Dialog>
	);
}

"use client";

import Link from "next/link";
import { AlertTriangle, BarChart3, Boxes, CalendarClock, ReceiptText, ShoppingBasket, Wallet } from "lucide-react";
import type { ReactNode } from "react";
import { useApiList } from "@/shared/api/hooks";
import { useScope } from "@/shared/auth/scope";
import { AccessGuard, useSession, userDisplayName } from "@/shared/auth/session";
import { formatDate, todayISO } from "@/shared/lib/format";
import { add, dec, formatMoney } from "@/shared/lib/money";
import { renderValue } from "@/shared/screens/cells";
import type { Row } from "@/shared/screens/types";
import { Table, type TableColumn } from "@/shared/ui/Table";
import { ReportRefresh } from "./ReportRefresh";

function Stat({ icon, label, value, hint }: { icon: ReactNode; label: string; value: ReactNode; hint?: string }) {
	return (
		<div className="rounded-xl border border-text-200 bg-surface p-4">
			<div className="flex items-center gap-2 text-sm text-text-500">
				<span className="flex size-8 items-center justify-center rounded-lg bg-brand-subtle text-brand-fg [&_svg]:size-4">{icon}</span>
				{label}
			</div>
			<p className="mt-3 text-2xl font-semibold tabular-nums tracking-tight text-text-900">{value}</p>
			{hint && <p className="mt-1 text-xs text-text-500">{hint}</p>}
		</div>
	);
}

function Panel({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
	return (
		<section className="space-y-3 rounded-xl border border-text-200 bg-surface p-4 sm:p-5">
			<div className="flex items-center justify-between gap-2">
				<h2 className="text-base font-semibold text-text-900">{title}</h2>
				{action}
			</div>
			{children}
		</section>
	);
}

export function Dashboard() {
	const { me, can, hasModule } = useSession();
	const locationId = useScope((s) => s.locationId);
	const today = todayISO();
	const scope = locationId ? { location_id: locationId } : {};

	const canReports = can("reports.view");
	const canStock = can("inventory.view");
	const sales = useApiList("/reports/daily-sales", { from: today, to: today, ...scope, limit: 200 }, { enabled: canReports, refetchInterval: 60_000 });
	const tenders = useApiList("/reports/daily-tenders", { from: today, to: today, ...scope, limit: 200 }, { enabled: canReports, refetchInterval: 60_000 });
	const low = useApiList("/inventory/replenishment-status", { ...scope, limit: 8 }, { enabled: canStock });
	const expiring = useApiList("/inventory/expiring-lots", { days: 30, limit: 8 }, { enabled: canStock && hasModule("lot_tracking") });

	const rows = sales.data?.items ?? [];
	const net = add(...rows.map((r) => dec(r.net_sales ?? r.total)));
	const tickets = rows.reduce((n, r) => n + Number(r.tickets ?? r.ticket_count ?? 0), 0);
	const avg = tickets > 0 ? net.div(tickets) : dec(0);

	// Tender mix: group by tender, biggest first.
	const mix = new Map<string, ReturnType<typeof dec>>();
	for (const t of tenders.data?.items ?? []) {
		const k = String(t.tender_name ?? t.tender_code ?? t.tender_type_id ?? "Other");
		mix.set(k, (mix.get(k) ?? dec(0)).plus(dec(t.amount)));
	}
	const mixRows = [...mix.entries()].sort((a, b) => b[1].comparedTo(a[1]));
	const mixTotal = mixRows.reduce((s, [, v]) => s.plus(v), dec(0));

	const lowCols: TableColumn<Row>[] = [
		{ key: "item", header: "Item", cell: (r) => r.name ?? r.sku ?? r.variant_id },
		{ key: "on", header: "On hand", align: "right", cell: (r) => renderValue("qty", r.on_hand) },
		{ key: "rp", header: "Reorder at", align: "right", cell: (r) => renderValue("qty", r.reorder_point) },
	];
	const expCols: TableColumn<Row>[] = [
		{ key: "lot", header: "Lot", cell: (r) => r.lot_no ?? r.id },
		{ key: "exp", header: "Expires", cell: (r) => formatDate(r.expiry_date) },
		{ key: "qty", header: "Qty", align: "right", cell: (r) => renderValue("qty", r.qty ?? r.on_hand) },
	];

	const updated = sales.dataUpdatedAt ? new Date(sales.dataUpdatedAt).toLocaleTimeString("en-PH", { hour: "2-digit", minute: "2-digit" }) : undefined;

	return (
		<AccessGuard anyPerm={["reports.view", "inventory.view"]}>
		<div className="space-y-6">
			<div className="flex flex-wrap items-end justify-between gap-3">
				<div className="space-y-1">
					<h2 className="text-2xl font-semibold tracking-tight text-text-900">Welcome back, {userDisplayName(me).split(" ")[0]}</h2>
					<p className="text-sm text-text-500">
						{formatDate(today)}
						{updated && canReports ? ` · Updated ${updated}` : ""}
					</p>
				</div>
				<ReportRefresh />
			</div>

			{canReports && (
				<>
					<div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
						<Stat icon={<BarChart3 />} label="Net sales today" value={formatMoney(net)} />
						<Stat icon={<ReceiptText />} label="Tickets" value={tickets} />
						<Stat icon={<ShoppingBasket />} label="Average basket" value={formatMoney(avg)} />
						<Stat icon={<Wallet />} label="Tenders used" value={mixRows.length} hint={mixRows[0] ? `Most: ${mixRows[0][0]}` : undefined} />
					</div>
					<Panel title="Tender mix">
						{mixRows.length === 0 ? (
							<p className="text-sm text-text-500">No payments recorded today.</p>
						) : (
							<ul className="space-y-3">
								{mixRows.map(([k, v]) => {
									const pct = mixTotal.isZero() ? 0 : v.div(mixTotal).times(100).toNumber();
									return (
										<li key={k}>
											<div className="mb-1 flex justify-between text-sm">
												<span className="font-medium text-text-900">{k}</span>
												<span className="tabular-nums text-text-600">{formatMoney(v)} · {pct.toFixed(0)}%</span>
											</div>
											<div className="h-2 overflow-hidden rounded-full bg-text-100" role="img" aria-label={`${k}: ${pct.toFixed(0)} percent`}>
												<div className="h-full rounded-full bg-brand" style={{ width: `${pct}%` }} />
											</div>
										</li>
									);
								})}
							</ul>
						)}
					</Panel>
				</>
			)}

			{canStock && (
				<div className="grid gap-4 xl:grid-cols-2">
					<Panel title="Low stock" action={<Link href="/inventory/replenishment" className="text-sm font-medium text-brand-fg hover:underline">View all</Link>}>
						<Table caption="Low stock items" columns={lowCols} rows={low.data?.items ?? []} loading={low.isLoading} getRowKey={(r, i) => String(r.variant_id ?? i)} empty={<div className="flex items-center gap-2 text-sm text-text-500"><Boxes className="size-4" /> Everything is above its reorder point.</div>} />
					</Panel>
					{hasModule("lot_tracking") && (
						<Panel title="Expiring within 30 days" action={<Link href="/inventory/lots" className="text-sm font-medium text-brand-fg hover:underline">View lots</Link>}>
							<Table caption="Expiring lots" columns={expCols} rows={expiring.data?.items ?? []} loading={expiring.isLoading} getRowKey={(r, i) => String(r.id ?? i)} empty={<div className="flex items-center gap-2 text-sm text-text-500"><CalendarClock className="size-4" /> No lots expire in the next 30 days.</div>} />
						</Panel>
					)}
				</div>
			)}

			{(sales.isError || low.isError) && (
				<div className="flex items-center gap-2 rounded-lg bg-warning-50 px-3 py-2 text-sm text-warning-800">
					<AlertTriangle className="size-4" /> Some figures couldn&apos;t be loaded. Try Refresh data.
				</div>
			)}
		</div>
		</AccessGuard>
	);
}

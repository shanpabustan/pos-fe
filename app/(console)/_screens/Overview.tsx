"use client";

import Link from "next/link";
import { CalendarClock, CircleAlert, Hourglass } from "lucide-react";
import type { ReactNode } from "react";
import { useApiGet } from "@/shared/api/hooks";
import { describeError } from "@/shared/api/client";
import { formatDate, humanize } from "@/shared/lib/format";
import { formatMoney } from "@/shared/lib/money";
import type { Row } from "@/shared/screens/types";
import { Callout } from "@/shared/ui/Callout";
import { StatusBadge } from "@/shared/ui/StatusBadge";

/** [{ currency_code, amount }] as one line per currency. */
function Money({ rows }: { rows?: Row[] }) {
	if (!rows?.length) return <span className="text-text-400">–</span>;
	return (
		<span className="flex flex-col">
			{rows.map((r) => (
				<span key={String(r.currency_code)}>{formatMoney(String(r.amount), String(r.currency_code))}</span>
			))}
		</span>
	);
}

function Tile({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
	return (
		<div className="rounded-xl border border-text-200 bg-surface p-4">
			<p className="text-sm text-text-500">{label}</p>
			<div className="mt-2 text-3xl font-semibold tabular-nums tracking-tight text-text-900">{children}</div>
			{hint && <p className="mt-1 text-xs text-text-500">{hint}</p>}
		</div>
	);
}

function ActionList({ title, icon: Icon, tone, rows }: { title: string; icon: typeof Hourglass; tone: string; rows: Row[] }) {
	return (
		<section className="rounded-xl border border-text-200 bg-surface p-4" aria-label={title}>
			<h2 className="mb-3 flex items-center gap-2 text-base font-semibold text-text-900">
				<Icon className={`size-4 ${tone}`} aria-hidden /> {title} <span className="ml-auto text-sm font-normal tabular-nums text-text-500">{rows.length}</span>
			</h2>
			{rows.length === 0 ? (
				<p className="text-sm text-text-500">Nothing here.</p>
			) : (
				<ul className="divide-y divide-text-100">
					{rows.map((r) => {
						const d = Number(r.days_to_end);
						return (
							<li key={String(r.tenant_id)}>
								<Link href={`/console/tenants/${r.tenant_id}?tab=subscription`} className="flex items-center justify-between gap-3 py-2.5 text-sm hover:text-brand-fg focus-visible:outline-2 focus-visible:outline-brand">
									<span className="min-w-0">
										<span className="block truncate font-medium text-text-900">{String(r.name)}</span>
										<span className="text-xs text-text-500">
											{String(r.plan_code ?? "")} · ends {formatDate(String(r.current_period_end ?? "").slice(0, 10))}
											{r.price !== null && r.price !== undefined ? ` · ${formatMoney(String(r.price), String(r.currency_code ?? "PHP"))}` : ""}
										</span>
									</span>
									<span className="shrink-0 rounded-full bg-text-100 px-2 py-0.5 text-xs font-medium tabular-nums">{d < 0 ? `${Math.abs(d)} d over` : d === 0 ? "today" : `${d} d`}</span>
								</Link>
							</li>
						);
					})}
				</ul>
			)}
		</section>
	);
}

function Breakdown({ title, counts, href }: { title: string; counts: [string, number][]; href?: (k: string) => string }) {
	return (
		<section className="rounded-xl border border-text-200 bg-surface p-4 sm:p-5">
			<h2 className="mb-3 text-base font-semibold text-text-900">{title}</h2>
			{counts.length === 0 ? <p className="text-sm text-text-500">Nothing yet.</p> : (
				<ul className="flex flex-wrap gap-3">
					{counts.map(([k, n]) => {
						const body = (
							<>
								<StatusBadge status={k.replace(/_/g, " ")} size="sm" />
								<span className="text-lg font-semibold tabular-nums">{n}</span>
							</>
						);
						return <li key={k}>{href ? <Link href={href(k)} className="flex items-center gap-2 rounded-lg border border-text-200 px-3 py-2 hover:bg-brand-subtle">{body}</Link> : <span className="flex items-center gap-2 rounded-lg border border-text-200 px-3 py-2">{body}</span>}</li>;
					})}
				</ul>
			)}
		</section>
	);
}

/**
 * GET /platform/overview (Frontend-Build.md §11.2). KPI tiles, three action
 * lists (trials ending, renewals due, past due), subscription and tenant
 * breakdowns, and tenants by plan.
 */
export function ConsoleOverview() {
	const o = useApiGet<Row>("/platform/overview", undefined, { refetchInterval: 60_000 });
	if (o.isError) return <Callout tone="danger">{describeError(o.error)}</Callout>;
	if (!o.data) return <p className="text-sm text-text-500">Loading…</p>;
	const d = o.data;
	const tenantTotal = Object.values((d.tenants ?? {}) as Record<string, number>).reduce((a, b) => a + b, 0);

	return (
		<div className="space-y-6">
			<div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
				<Tile label="Tenants" hint={`${d.new_tenants_this_month ?? 0} new this month`}>{tenantTotal}</Tile>
				<Tile label="MRR" hint="Active subscriptions, per month"><Money rows={d.mrr} /></Tile>
				<Tile label="Payments, last 30 days"><Money rows={d.payments_30d} /></Tile>
				<Tile label="Tenant sales, last 30 days"><Money rows={d.tenant_sales_30d} /></Tile>
				<Tile label="Devices seen in 24 h" hint={`${d.paired_devices ?? 0} paired of ${d.terminals ?? 0} terminals`}>{d.devices_seen_24h ?? 0}</Tile>
				<Tile label="Active support sessions">{d.active_support_sessions ?? 0}</Tile>
			</div>

			<div className="grid gap-4 xl:grid-cols-3">
				<ActionList title="Trials ending in 7 days" icon={Hourglass} tone="text-amber-700" rows={d.trials_ending_7d ?? []} />
				<ActionList title="Renewals due in 7 days" icon={CalendarClock} tone="text-blue-700" rows={d.renewals_due_7d ?? []} />
				<ActionList title="Past due" icon={CircleAlert} tone="text-red-700" rows={d.past_due ?? []} />
			</div>

			<Breakdown title="Tenants by status" counts={Object.entries((d.tenants ?? {}) as Record<string, number>)} href={(k) => `/console/tenants?status=${k}`} />
			<Breakdown title="Subscriptions by status" counts={Object.entries((d.subscriptions ?? {}) as Record<string, number>)} href={(k) => `/console/subscriptions?status=${k}`} />
			<section className="rounded-xl border border-text-200 bg-surface p-4 sm:p-5">
				<h2 className="mb-3 text-base font-semibold text-text-900">Tenants by plan</h2>
				{(d.by_plan ?? []).length === 0 ? <p className="text-sm text-text-500">No live subscriptions.</p> : (
					<ul className="flex flex-wrap gap-3">
						{(d.by_plan as Row[]).map((p) => (
							<li key={String(p.plan_code)}>
								<Link href={`/console/subscriptions?plan_code=${p.plan_code}`} className="flex items-center gap-2 rounded-lg border border-text-200 px-3 py-2 hover:bg-brand-subtle">
									<span className="text-sm">{String(p.plan_name ?? humanize(String(p.plan_code)))}</span>
									<span className="text-lg font-semibold tabular-nums">{String(p.tenants)}</span>
								</Link>
							</li>
						))}
					</ul>
				)}
			</section>
		</div>
	);
}

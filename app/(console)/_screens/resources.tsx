// app/(console)/_screens/resources.tsx — the Platform Console list screens as
// data (Frontend-Build.md §11.2), rendered by the same <ResourceScreen> as the
// Back Office. Paths starting /platform/ are sent with the console session.
import Link from "next/link";
import { Plus } from "lucide-react";
import { Gate } from "@/shared/auth/session";
import { formatDateTime } from "@/shared/lib/format";
import { Dash, renderValue } from "@/shared/screens/cells";
import { formatMoney } from "@/shared/lib/money";
import { Badge } from "@/shared/ui/Badge";
import type { Column, FieldDef, ResourceConfig, Row } from "@/shared/screens/types";
import { buttonStyles } from "@/shared/ui/Button";
import { JsonDiff } from "@/shared/ui/JsonDiff";

const opt = (...v: string[]) => v.map((x) => ({ value: x, label: x.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase()) }));
const status: Column = { key: "status", header: "Status", kind: "status" };

const PLAN_FIELDS: FieldDef[] = [
	{ name: "name", label: "Name", required: true },
	{ name: "description", label: "Description", type: "textarea" },
	{ name: "price", label: "Price", type: "money", required: true },
	{ name: "currency_code", label: "Currency", default: "PHP", required: true },
	{ name: "billing_period", label: "Billing period", type: "select", options: opt("monthly", "yearly"), default: "monthly", required: true },
	{ name: "trial_days", label: "Trial days", type: "integer", default: "14" },
	{ name: "grace_days", label: "Grace days", type: "integer", default: "7", helper: "How long a tenant keeps working after a missed payment." },
	{ name: "limits", label: "Limits (JSON)", type: "json", default: '{"max_locations": 3, "max_terminals": 5, "max_staff": 20}', helper: "max_locations and max_terminals are enforced. max_staff is only reported. Use null for no limit." },
	{ name: "included_modules", label: "Included modules (JSON list)", type: "json", default: '["retail_core"]' },
	{ name: "is_active", label: "Available to choose", type: "checkbox", default: true, editOnly: true },
];

export const CONSOLE_RESOURCES: Record<string, ResourceConfig> = {
	tenants: {
		title: "Tenants",
		description: "Every customer organisation on the platform.",
		path: "/platform/tenants",
		guard: { perm: "console.read" },
		href: (r) => `/console/tenants/${r.id}`,
		columns: [
			{ key: "name", header: "Tenant", render: (r) => (<div><p className="font-medium text-text-900">{r.name}</p><p className="font-mono text-xs text-text-500">{r.slug}</p></div>), csv: (r) => `${r.name} (${r.slug})` },
			status,
			{ key: "plan", header: "Plan", kind: "badge", render: (r) => r.plan_code },
			{ key: "subscription_status", header: "Subscription", kind: "status" },
			{ key: "locations", header: "Locations", align: "right", render: (r) => r.locations ?? r.location_count },
			{ key: "terminals", header: "Terminals", align: "right", render: (r) => r.terminals ?? r.terminal_count },
			{ key: "paired", header: "Paired devices", align: "right", render: (r) => r.paired_devices ?? r.paired_device_count },
			{ key: "members", header: "Members", align: "right", render: (r) => r.members ?? r.member_count },
		],
		filters: [{ key: "status", label: "Status", options: opt("trial", "active", "suspended", "closed") }],
		toolbar: (
			<Gate perm="console.provision">
				<Link href="/console/tenants/new" className={buttonStyles()}><Plus /> Provision tenant</Link>
			</Gate>
		),
	},
	subscriptions: {
		title: "Subscriptions",
		description: "Every tenant's plan and billing state. Billing is manual: payments are recorded here, nothing charges cards.",
		path: "/platform/subscriptions",
		guard: { perm: "console.read" },
		search: false,
		href: (r) => `/console/tenants/${r.tenant_id ?? r.id}?tab=subscription`,
		columns: [
			{ key: "tenant", header: "Tenant", render: (r) => (<div><p className="font-medium text-text-900">{r.tenant_name ?? r.name}</p><p className="font-mono text-xs text-text-500">{r.tenant_slug ?? r.slug}</p></div>), csv: (r) => r.tenant_name ?? r.name },
			{ key: "plan", header: "Plan", kind: "badge", render: (r) => r.plan_code ?? r.plan_name },
			{ key: "status", header: "Status", render: (r) => (<span className="inline-flex flex-wrap items-center gap-1.5">{renderValue("status", r.status)}{(r.cancel_at_period_end ?? r.cancels_at_period_end) && <Badge tone="warning" size="sm">Cancels at period end</Badge>}</span>), csv: (r) => r.status },
			{ key: "current_period_end", header: "Period ends", kind: "date", render: (r) => renderValue("date", String(r.current_period_end ?? "").slice(0, 10) || undefined) },
			{ key: "grace_ends_at", header: "Grace ends", render: (r) => (r.status === "past_due" ? renderValue("date", String(r.grace_ends_at ?? r.grace_end ?? "").slice(0, 10) || undefined) : <Dash />) },
			{ key: "price", header: "Price", render: (r) => (r.price !== undefined ? formatMoney(r.price, r.currency_code ?? "PHP") : <Dash />), align: "right", csv: (r) => r.price },
			{ key: "addons", header: "Add-ons", render: (r) => (Array.isArray(r.addon_modules) && r.addon_modules.length ? r.addon_modules.join(", ") : <Dash />) },
		],
		filters: [
			{ key: "status", label: "Status", options: [{ value: "live", label: "Live (trial, active, past due)" }, ...opt("trialing", "active", "past_due", "cancelled", "expired")] },
			{ key: "plan_code", label: "Plan", lookup: { path: "/platform/plans", valueKey: "code", label: (r) => String(r.name ?? r.code) } },
			{ key: "ending_within_days", label: "Ending within (days)", type: "text" },
		],
	},
	plans: {
		title: "Plans",
		description: "Changing a plan's limits or modules applies to every tenant on it at once. Retire a plan instead of deleting it: tenants keep it, but it cannot be chosen.",
		path: "/platform/plans",
		guard: { perm: "console.plans" },
		search: false,
		rowLabel: (r) => String(r.name ?? r.code),
		columns: [
			{ key: "code", header: "Code", kind: "mono" },
			{ key: "name", header: "Name" },
			{ key: "price", header: "Price", align: "right", render: (r) => (r.price !== undefined ? `${formatMoney(r.price, r.currency_code ?? "PHP")} / ${r.billing_period ?? "month"}` : <Dash />), csv: (r) => r.price },
			{ key: "trial_days", header: "Trial", render: (r) => (r.trial_days ? `${r.trial_days} d` : <Dash />) },
			{ key: "grace_days", header: "Grace", render: (r) => (r.grace_days ? `${r.grace_days} d` : <Dash />) },
			{ key: "limits", header: "Limits", render: (r) => (r.limits ? Object.entries(r.limits).map(([k, v]) => `${k.replace("max_", "")}: ${v ?? "∞"}`).join(" · ") : <Dash />), csv: (r) => JSON.stringify(r.limits) },
			{ key: "included_modules", header: "Modules", render: (r) => (Array.isArray(r.included_modules ?? r.modules) ? (r.included_modules ?? r.modules).join(", ") : <Dash />) },
			{ key: "is_active", header: "Active", kind: "bool" },
		],
		create: { guard: { perm: "console.plans" }, label: "New plan", fields: [{ name: "code", label: "Code", required: true }, ...PLAN_FIELDS] },
		edit: {
			guard: { perm: "console.plans" },
			path: (r) => `/platform/plans/${r.id}`,
			fields: PLAN_FIELDS,
			confirm: (_v, r) => {
				const n = r.tenant_count ?? r.tenants ?? r.subscriptions;
				return `This applies to ${n !== undefined ? `all ${n} tenant${Number(n) === 1 ? "" : "s"}` : "every tenant"} on ${r.name ?? r.code} immediately: new limits and modules take effect for all of them.`;
			},
		},
	},
	"support-sessions": {
		title: "Support sessions",
		description: "Time-boxed access into a tenant's Back Office. The tenant can see each session, and every action is audited.",
		path: "/platform/support-sessions",
		guard: { perm: "console.read" },
		search: false,
		columns: [{ key: "tenant", header: "Tenant", render: (r) => r.tenant_name ?? r.tenant_slug ?? r.tenant_id }, { key: "admin", header: "Admin", render: (r) => r.admin_email ?? r.admin_name ?? r.admin_user_id }, { key: "reason", header: "Reason" }, { key: "expires_at", header: "Ends", kind: "datetime" }, { key: "active", header: "Status", render: (r) => renderValue("status", r.active ? "active" : "ended"), csv: (r) => (r.active ? "active" : "ended") }],
		filters: [{ key: "active_only", label: "Active only", type: "checkbox" }],
		actions: [{ label: "End session", destructive: true, guard: { perm: "console.support" }, when: (r) => !!r.active, path: (r) => `/platform/support-sessions/${r.id}/end`, confirm: { title: "End this support session?", notice: "The admin's access token stops working immediately." }, success: "Session ended." }],
	},
	admins: {
		title: "Console admins",
		description: "The platform operator team. The API refuses to remove the last active super admin.",
		path: "/platform/admins",
		guard: { perm: "console.admins" },
		search: false,
		columns: [{ key: "display_name", header: "Name" }, { key: "email", header: "Email" }, { key: "role", header: "Role", kind: "badge" }, status, { key: "last_login_at", header: "Last sign-in", kind: "datetime" }],
		create: {
			guard: { perm: "console.admins" },
			label: "Add admin",
			fields: [{ name: "email", label: "Email", type: "email", required: true }, { name: "display_name", label: "Name", required: true }, { name: "role", label: "Role", type: "select", options: opt("super_admin", "support", "billing"), required: true, default: "support" }],
			secret: (res) => (res.temporary_password ? { title: "Admin added", label: "Temporary password", value: String(res.temporary_password), note: "Shown once. Share it securely; they should change it at first sign-in." } : undefined),
		},
		edit: { guard: { perm: "console.admins" }, path: (r) => `/platform/admins/${r.id}`, fields: [{ name: "role", label: "Role", type: "select", options: opt("super_admin", "support", "billing"), required: true }, { name: "status", label: "Status", type: "select", options: opt("active", "disabled") }] },
	},
	audit: {
		title: "Console audit",
		description: "Every console action: who, what, which tenant, from where.",
		path: "/platform/audit",
		guard: { perm: "console.read" },
		search: false,
		columns: [{ key: "created_at", header: "When", kind: "datetime" }, { key: "action", header: "Action", kind: "badge" }, { key: "admin", header: "Admin", render: (r) => r.admin_email ?? r.admin_user_id }, { key: "tenant_id", header: "Tenant", kind: "mono" }, { key: "ip", header: "IP", render: (r) => r.ip ?? r.ip_address }],
		filters: [{ key: "tenant_id", label: "Tenant ID", type: "text" }, { key: "admin_user_id", label: "Admin ID", type: "text" }, { key: "action", label: "Action", type: "text" }],
		rowLabel: (r) => String(r.action ?? "event"),
		detail: (r: Row) => (
			<section className="space-y-3 rounded-xl border border-text-200 p-4">
				<h3 className="text-sm font-semibold text-text-900">Details</h3>
				<JsonDiff before={undefined} after={(r.details ?? {}) as Record<string, unknown>} />
				<dl className="grid grid-cols-2 gap-2 border-t border-text-100 pt-3 text-xs text-text-500">
					<div><dt className="font-medium text-text-700">Request ID</dt><dd className="break-all font-mono">{String(r.request_id ?? "-")}</dd></div>
					<div><dt className="font-medium text-text-700">When</dt><dd>{formatDateTime(r.created_at)}</dd></div>
				</dl>
			</section>
		),
	},
};

// shared/layout/navigation.ts — Back Office navigation, in one place.
// The sidebar, the header's page title and its breadcrumb all read from this
// list. Each entry can carry a guard (perm / anyPerm / module) that mirrors
// the backend's RequirePermission / RequireModule: the sidebar hides what the
// user can't use. To add a page, add an entry here, a screen in
// app/(private)/_screens/registry.tsx, and (for a new top-level section) its
// prefix to PRIVATE_PAGE_PREFIXES in proxy.ts.
import {
	Boxes,
	Building2,
	ClipboardList,
	Cog,
	LayoutDashboard,
	MonitorSmartphone,
	Plug,
	ReceiptText,
	ScrollText,
	ShieldCheck,
	ShoppingCart,
	Tag,
	Truck,
	UtensilsCrossed,
	Users,
	Warehouse,
	BarChart3,
	type LucideIcon,
} from "lucide-react";
import type { Guard } from "@/shared/auth/session";
import type { BreadcrumbItem } from "@/shared/ui/Breadcrumb";

export type NavLink = Guard & { label: string; href: string };

export type NavItem = Guard & {
	label: string;
	icon: LucideIcon;
	/** A page link. Leave out when the item only groups `children`. */
	href?: string;
	children?: NavLink[];
};

export type NavSection = { title: string; items: NavItem[] };

export const NAV_SECTIONS: NavSection[] = [
	{
		title: "Overview",
		items: [{ label: "Dashboard", icon: LayoutDashboard, href: "/dashboard", anyPerm: ["reports.view", "inventory.view"] }],
	},
	{
		title: "Trade",
		items: [
			{
				label: "Sales",
				icon: ReceiptText,
				anyPerm: ["sales.view"],
				children: [
					{ label: "Sales", href: "/sales", perm: "sales.view" },
					{ label: "Returns", href: "/sales/returns", perm: "sales.view" },
					{ label: "Cash sessions", href: "/sales/cash-sessions", perm: "sales.view" },
					{ label: "Readings (X/Z)", href: "/sales/readings", perm: "sales.view" },
					{ label: "Tenders", href: "/sales/tenders", perm: "sales.setup" },
				],
			},
			{
				label: "Catalog",
				icon: Boxes,
				perm: "catalog.view",
				children: [
					{ label: "Products", href: "/catalog/products" },
					{ label: "Site products", href: "/catalog/site-products", perm: "catalog.view" },
					{ label: "Categories", href: "/catalog/categories" },
					{ label: "Tax categories", href: "/catalog/tax-categories" },
					{ label: "Units of measure", href: "/catalog/uoms" },
				],
			},
			{
				label: "Pricing",
				icon: Tag,
				anyPerm: ["pricing.manage", "pricing.promo_manage"],
				children: [
					{ label: "Price lists", href: "/pricing/price-lists", perm: "pricing.manage" },
					{ label: "Promotions", href: "/pricing/promotions", anyPerm: ["pricing.manage", "pricing.promo_manage"] },
					{ label: "Discount types", href: "/pricing/discount-types", anyPerm: ["pricing.manage", "pricing.promo_manage"] },
					{ label: "Price check", href: "/pricing/price-check", perm: "pricing.manage" },
				],
			},
			{
				label: "Inventory",
				icon: Warehouse,
				perm: "inventory.view",
				children: [
					{ label: "Stock on hand", href: "/inventory/balances" },
					{ label: "Movements", href: "/inventory/movements" },
					{ label: "Adjustments", href: "/inventory/adjustments" },
					{ label: "Transfers", href: "/inventory/transfers" },
					{ label: "Counts", href: "/inventory/counts" },
					{ label: "Reservations", href: "/inventory/reservations" },
					{ label: "Replenishment", href: "/inventory/replenishment" },
					{ label: "Lots & expiry", href: "/inventory/lots", module: "lot_tracking" },
					{ label: "Serials", href: "/inventory/serials", module: "serial_tracking" },
					{ label: "Reason codes", href: "/inventory/reason-codes" },
				],
			},
			{
				label: "Purchasing",
				icon: Truck,
				anyPerm: ["purchasing.manage", "purchasing.approve", "purchasing.receive"],
				children: [
					{ label: "Suppliers", href: "/purchasing/suppliers", perm: "purchasing.manage" },
					{ label: "Supplier items", href: "/purchasing/supplier-items", perm: "purchasing.manage" },
					{ label: "Purchase orders", href: "/purchasing/purchase-orders" },
					{ label: "Goods receipts", href: "/purchasing/goods-receipts" },
					{ label: "Supplier returns", href: "/purchasing/supplier-returns" },
					{ label: "Suggested orders", href: "/purchasing/suggested-orders", perm: "purchasing.manage" },
					{ label: "Inter-company", href: "/purchasing/intercompany", module: "franchise" },
					{ label: "Franchise royalty", href: "/purchasing/franchise-royalty", module: "franchise" },
				],
			},
			{
				label: "Customers",
				icon: Users,
				perm: "crm.view",
				children: [
					{ label: "Customers", href: "/customers" },
					{ label: "Groups", href: "/customers/groups" },
					{ label: "Loyalty", href: "/customers/loyalty", module: "loyalty" },
					{ label: "Gift cards & store credit", href: "/customers/gift-cards", perm: "stored_value.manage" },
				],
			},
			{
				label: "F&B",
				icon: UtensilsCrossed,
				module: "fnb",
				anyPerm: ["fnb.manage", "fnb.serve"],
				children: [
					{ label: "Floor plan", href: "/fnb/floor" },
					{ label: "Areas", href: "/fnb/areas", perm: "fnb.manage" },
					{ label: "Tables", href: "/fnb/tables", perm: "fnb.manage" },
					{ label: "Kitchen stations", href: "/fnb/stations", perm: "fnb.manage" },
					{ label: "Reservations", href: "/fnb/reservations" },
				],
			},
			{
				label: "Reports",
				icon: BarChart3,
				perm: "reports.view",
				children: [
					{ label: "Daily sales", href: "/reports/daily-sales" },
					{ label: "Daily tenders", href: "/reports/daily-tenders" },
					{ label: "Stock snapshot", href: "/reports/stock-snapshot" },
				],
			},
		],
	},
	{
		title: "Administration",
		items: [
			{
				label: "Organisation",
				icon: Building2,
				perm: "org.manage",
				children: [
					{ label: "Org tree", href: "/organisation/units" },
					{ label: "Legal entities", href: "/organisation/legal-entities" },
					{ label: "Locations", href: "/organisation/locations" },
					{ label: "Terminals", href: "/organisation/terminals" },
					{ label: "Document sequences", href: "/organisation/document-sequences" },
				],
			},
			{
				label: "Access",
				icon: ShieldCheck,
				perm: "iam.manage",
				children: [
					{ label: "Roles", href: "/access/roles" },
					{ label: "Users", href: "/access/users" },
				],
			},
			{
				label: "Integrations",
				icon: Plug,
				perm: "integration.manage",
				children: [
					{ label: "Webhooks", href: "/integrations/webhooks" },
					{ label: "External IDs", href: "/integrations/external-ids" },
					{ label: "Imports", href: "/integrations/imports" },
				],
			},
			{
				label: "Audit",
				icon: ScrollText,
				perm: "audit.view",
				children: [
					{ label: "Audit log", href: "/audit/logs" },
					{ label: "Business events", href: "/audit/events" },
				],
			},
			{
				label: "Settings",
				icon: Cog,
				children: [
					{ label: "Tenant profile", href: "/settings/tenant" },
					{ label: "Feature modules", href: "/settings/features" },
					{ label: "Settings", href: "/settings/keys" },
				],
			},
		],
	},
	{
		title: "Apps",
		items: [
			{ label: "POS terminal", icon: ShoppingCart, href: "/pos", perm: "sales.sell" },
			{ label: "Kitchen display", icon: ClipboardList, href: "/kds", perm: "fnb.kitchen", module: "fnb" },
			{ label: "Component library", icon: MonitorSmartphone, href: "/components" },
		],
	},
];

/** Drops entries the user can't reach. A group with no visible children disappears. */
export function filterNav(sections: NavSection[], allowed: (g: Guard) => boolean): NavSection[] {
	return sections
		.map((s) => ({
			...s,
			items: s.items
				.filter((i) => allowed({ module: i.module }) && (i.children ? true : allowed(i)))
				.map((i) => (i.children ? { ...i, children: i.children.filter((c) => allowed(c)) } : i))
				.filter((i) => !i.children || i.children.length > 0),
		}))
		.filter((s) => s.items.length > 0);
}

/** Pages reachable from somewhere other than the sidebar. */
export const OTHER_PAGES: { href: string; title: string; breadcrumb: BreadcrumbItem[] }[] = [
	{ href: "/profile", title: "Profile Settings", breadcrumb: [{ label: "Settings" }] },
	{ href: "/account", title: "Account", breadcrumb: [] },
	{ href: "/error-handler", title: "Error", breadcrumb: [] },
];

/** Where the breadcrumb's house icon goes inside the app. */
export const APP_HOME = "/dashboard";

const isWithin = (pathname: string, href: string) => pathname === href || pathname.startsWith(href + "/");

/** Title and breadcrumb for the current page, derived from NAV_SECTIONS. */
export function getPageMeta(pathname: string): { title: string; breadcrumb: BreadcrumbItem[] } {
	// Longest matching href wins, so /sales/returns beats /sales.
	let best: { len: number; title: string; breadcrumb: BreadcrumbItem[] } | undefined;
	const consider = (href: string, title: string, breadcrumb: BreadcrumbItem[]) => {
		if (isWithin(pathname, href) && (!best || href.length > best.len)) best = { len: href.length, title, breadcrumb };
	};
	for (const section of NAV_SECTIONS) {
		for (const item of section.items) {
			if (item.href) consider(item.href, item.label, [{ label: section.title }, { label: item.label }]);
			for (const child of item.children ?? [])
				consider(child.href, child.label, [{ label: item.label }, { label: child.label }]);
		}
	}
	for (const p of OTHER_PAGES) consider(p.href, p.title, p.breadcrumb);
	if (best) return { title: best.title, breadcrumb: best.breadcrumb };
	const last = pathname.split("/").filter(Boolean).pop() ?? "Dashboard";
	const title = last.replace(/-/g, " ").replace(/^\w/, (c) => c.toUpperCase());
	return { title, breadcrumb: [{ label: title }] };
}

export function isActive(pathname: string, item: NavItem) {
	return (item.href !== undefined && isWithin(pathname, item.href)) || !!item.children?.some((c) => isWithin(pathname, c.href));
}

export type NavLeaf = { label: string; href: string; group?: string; section: string; icon: LucideIcon };

/** Every page a user can open, in menu order. Drives the sidebar, the command palette and the landing page. */
export function leaves(sections: NavSection[]): NavLeaf[] {
	return sections.flatMap((s) =>
		s.items.flatMap((i) => (i.href ? [{ label: i.label, href: i.href, section: s.title, icon: i.icon }] : (i.children ?? []).map((c) => ({ label: c.label, href: c.href, group: i.label, section: s.title, icon: i.icon })))),
	);
}

/** The first page in an already-filtered menu: where the user lands. */
export const firstHref = (filtered: NavSection[]) => leaves(filtered)[0]?.href;

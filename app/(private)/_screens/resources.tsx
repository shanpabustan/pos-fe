// app/(private)/_screens/resources.tsx — the Back Office list screens as data.
// Endpoints follow Frontend-Build.md §5.2. Field names are the ones the guide
// and docs/postman use; where the guide doesn't name a field it is a
// best-effort guess, so check it against docs/postman when wiring a screen to
// the live API. Each entry is rendered by <ResourceScreen>.
import type { Column, FieldDef, FilterDef, Lookup, Option, ResourceConfig, Row } from "@/shared/screens/types";
import { AuditDiff, CountEntries, MembershipRoles, PinPanel, PriceListItems, ProductVariants, RolePermissions, WebhookDeliveries } from "./details";
import { Badge } from "@/shared/ui/Badge";
import { ReportRefresh } from "./custom/ReportRefresh";

const LOCATIONS: Lookup = { path: "/org/locations", label: (r) => (r.code ? `${r.code} · ${r.name}` : String(r.name)) };
const SUPPLIERS: Lookup = { path: "/purchasing/suppliers" };
const TAX: Lookup = { path: "/catalog/tax-categories", label: (r) => (r.rate !== undefined ? `${r.name} (${r.rate}%)` : String(r.name)) };
const UOMS: Lookup = { path: "/catalog/uoms", label: (r) => (r.code ? `${r.code} · ${r.name ?? ""}` : String(r.name)) };
const CATEGORIES: Lookup = { path: "/catalog/categories" };
const REASONS: Lookup = { path: "/inventory/reason-codes", valueKey: "code", label: (r) => `${r.code} · ${r.name ?? ""}` };

const opt = (...v: string[]): Option[] => v.map((x) => ({ value: x, label: x.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase()) }));

const created: Column = { key: "created_at", header: "Created", kind: "datetime" };
const status: Column = { key: "status", header: "Status", kind: "status" };
const name = (header = "Name"): Column => ({ key: "name", header });
const code: Column = { key: "code", header: "Code", kind: "mono" };

const from: FilterDef = { key: "from", label: "From", type: "date" };
const to: FilterDef = { key: "to", label: "To", type: "date" };
const locationFilter: FilterDef = { key: "location_id", label: "Location", lookup: LOCATIONS };

const line = (extra: FieldDef[] = []): FieldDef[] => [
	{ name: "variant_id", label: "Item", type: "variant", required: true },
	{ name: "qty", label: "Qty", type: "qty", required: true },
	...extra,
];
const lineCols = (extra: Column[] = []): Column[] => [
	{ key: "sku", header: "SKU", kind: "mono", render: (r) => r.sku ?? r.variant?.sku ?? r.variant_id },
	{ key: "name", header: "Item", render: (r) => r.name ?? r.variant?.name ?? r.description ?? "–" },
	{ key: "qty", header: "Qty", kind: "qty" },
	...extra,
];

const adjustPostLike = (base: string) => [
	{ label: "Post", primary: true, guard: { perm: "inventory.adjust" }, when: (r: Row) => r.status === "draft", path: (r: Row) => `${base}/${r.id}/post`, confirm: { title: "Post this document?", notice: "Posting updates stock and locks the document. The only undo is Reverse." }, success: "Posted." },
	{ label: "Reverse", destructive: true, guard: { perm: "inventory.adjust" }, when: (r: Row) => r.status === "posted", path: (r: Row) => `${base}/${r.id}/reverse`, confirm: { title: "Reverse this document?", notice: "This creates an offsetting document. The original stays on record.", remarks: true }, success: "Reversed." },
];

export const RESOURCES: Record<string, ResourceConfig> = {
	// ── Sales ───────────────────────────────────────────────────────────────
	sales: {
		title: "Sales",
		description: "Every sale rung up at a terminal. Open one to see the receipt, payments and discounts.",
		path: "/sales/sales",
		guard: { perm: "sales.view" },
		scopeParam: "location_id",
		search: "doc_no",
		columns: [
			{ key: "doc_no", header: "Receipt no.", kind: "mono" },
			{ key: "business_date", header: "Business date", kind: "date" },
			{ key: "completed_at", header: "Time", kind: "datetime", render: (r) => r.created_at ?? r.completed_at },
			{ key: "total", header: "Total", kind: "money" },
			status,
			{ key: "is_offline", header: "Offline", kind: "bool" },
		],
		filters: [{ key: "status", label: "Status", options: opt("completed", "voided") }, from, to, { key: "terminal_id", label: "Terminal", type: "text" }, { key: "customer_id", label: "Customer", type: "text" }],
		actions: [
			{
				label: "Void sale",
				destructive: true,
				guard: { perm: "sales.void" },
				when: (r) => r.status !== "voided",
				path: (r) => `/sales/sales/${r.id}/void`,
				confirm: { title: "Void this sale?", notice: "The sale is cancelled and stock is returned. A reason is recorded in the audit log.", remarks: { label: "Reason", required: true } },
				success: "Sale voided.",
			},
		],
		rowLabel: (r) => String(r.doc_no ?? r.id),
	},
	"sales/returns": {
		title: "Returns",
		description: "Returns are created from a sale's detail on the POS with Return items.",
		path: "/sales/returns",
		guard: { perm: "sales.view" },
		scopeParam: "location_id",
		columns: [{ key: "doc_no", header: "Return no.", kind: "mono" }, { key: "original_sale_id", header: "Original sale", kind: "mono" }, { key: "business_date", header: "Business date", kind: "date" }, { key: "total", header: "Refund", kind: "money" }, status, created],
		filters: [from, to],
	},
	"sales/cash-sessions": {
		title: "Cash sessions",
		description: "A cashier's shift on a terminal: opening float, counted cash and over/short.",
		path: "/sales/cash-sessions",
		guard: { perm: "sales.view" },
		scopeParam: "location_id",
		search: false,
		columns: [
			{ key: "terminal_id", header: "Terminal", kind: "mono" },
			{ key: "opened_at", header: "Opened", kind: "datetime" },
			{ key: "closed_at", header: "Closed", kind: "datetime" },
			{ key: "opening_float", header: "Float", kind: "money" },
			{ key: "counted_cash", header: "Counted", kind: "money" },
			{ key: "over_short", header: "Over / short", kind: "money" },
			status,
		],
		filters: [{ key: "status", label: "Status", options: opt("open", "closed", "reconciled") }],
	},
	"sales/readings": {
		title: "Readings (X / Z)",
		description: "X readings are mid-shift reports; Z readings close the trading day. Read-only and audit-sensitive.",
		path: "/sales/readings",
		guard: { perm: "sales.view" },
		search: false,
		columns: [{ key: "reading_type", header: "Type", kind: "badge", render: (r) => String(r.reading_type ?? "").toUpperCase() }, { key: "terminal_id", header: "Terminal", kind: "mono" }, { key: "business_date", header: "Business date", kind: "date" }, { key: "gross_sales", header: "Gross", kind: "money", render: undefined }, created],
		filters: [{ key: "reading_type", label: "Type", options: [{ value: "x", label: "X" }, { value: "z", label: "Z" }] }, { key: "terminal_id", label: "Terminal", type: "text" }],
	},
	"sales/tenders": {
		title: "Tender types",
		description: "Ways to pay. Enable them per location on the POS setup.",
		path: "/sales/tender-types",
		guard: { perm: "sales.setup" },
		columns: [code, name(), { key: "kind", header: "Kind", kind: "badge" }, { key: "allows_change", header: "Gives change", kind: "bool" }, { key: "is_active", header: "Active", kind: "bool" }],
		create: {
			guard: { perm: "sales.setup" },
			label: "Add tender",
			fields: [
				{ name: "code", label: "Code", required: true, helper: "Short and unique, e.g. CASH, GCASH." },
				{ name: "name", label: "Name", required: true },
				{ name: "kind", label: "Kind", type: "select", options: opt("cash", "card", "ewallet", "gift_card", "store_credit", "points", "other"), required: true },
				{ name: "allows_change", label: "Gives change", type: "checkbox" },
				{ name: "requires_reference", label: "Requires a reference number", type: "checkbox" },
			],
		},
	},

	// ── Catalog ─────────────────────────────────────────────────────────────
	"catalog/products": {
		title: "Products",
		description: "Sellable items and their variants. Edits use optimistic locking: if someone else saves first, you'll see a comparison.",
		path: "/catalog/products",
		guard: { perm: "catalog.view" },
		columns: [{ key: "sku", header: "SKU", kind: "mono", render: (r) => r.sku ?? r.code ?? r.variants?.[0]?.sku }, name(), { key: "product_type", header: "Type", kind: "badge" }, status],
		filters: [{ key: "category_id", label: "Category", lookup: CATEGORIES }, { key: "status", label: "Status", options: opt("active", "inactive") }],
		create: {
			guard: { perm: "catalog.manage" },
			label: "New product",
			fields: [
				{ name: "name", label: "Name", required: true },
				{ name: "product_type", label: "Type", type: "select", options: opt("standard", "service", "bundle", "recipe"), default: "standard", required: true },
				{ name: "category_id", label: "Category", type: "lookup", lookup: CATEGORIES },
				{ name: "base_uom_id", label: "Base unit", type: "lookup", lookup: UOMS, required: true },
				{ name: "tax_category_id", label: "Tax category", type: "lookup", lookup: TAX, required: true },
				{ name: "is_weighed", label: "Sold by weight", type: "checkbox" },
				{ name: "age_restricted_min", label: "Minimum age", type: "integer", helper: "Leave blank if not age-restricted." },
				{ name: "track_lots", label: "Track lots and expiry", type: "checkbox", module: "lot_tracking" },
				{ name: "track_serials", label: "Track serial numbers", type: "checkbox", module: "serial_tracking" },
			],
		},
		edit: {
			guard: { perm: "catalog.manage" },
			path: (r) => `/catalog/products/${r.id}`,
			fields: [
				{ name: "name", label: "Name", required: true },
				{ name: "category_id", label: "Category", type: "lookup", lookup: CATEGORIES },
				{ name: "tax_category_id", label: "Tax category", type: "lookup", lookup: TAX, required: true },
				{ name: "is_weighed", label: "Sold by weight", type: "checkbox" },
				{ name: "age_restricted_min", label: "Minimum age", type: "integer" },
				{ name: "status", label: "Status", type: "select", options: opt("active", "inactive") },
			],
		},
		detail: (r) => <ProductVariants product={r} />,
	},
	"catalog/categories": {
		title: "Categories",
		path: "/catalog/categories",
		guard: { perm: "catalog.view" },
		columns: [code, name(), { key: "parent_id", header: "Parent", kind: "mono" }],
		create: { guard: { perm: "catalog.manage" }, label: "Add category", fields: [{ name: "name", label: "Name", required: true }, { name: "parent_id", label: "Parent category", type: "lookup", lookup: CATEGORIES }] },
	},
	"catalog/tax-categories": {
		title: "Tax categories",
		description: "VAT categories and their current rates. A product's tax category decides how it is taxed at the till.",
		path: "/catalog/tax-categories",
		guard: { perm: "catalog.view" },
		search: false,
		columns: [code, name(), { key: "rate", header: "Current rate", render: (r) => (r.rate !== undefined && r.rate !== null ? `${r.rate}%` : "-") }, { key: "is_vat_exempt", header: "VAT-exempt", kind: "bool" }],
	},
	"catalog/uoms": {
		title: "Units of measure",
		path: "/catalog/uoms",
		guard: { perm: "catalog.view" },
		columns: [code, name(), { key: "decimals", header: "Decimals" }],
		create: { guard: { perm: "catalog.manage" }, label: "Add unit", fields: [{ name: "code", label: "Code", required: true, helper: "e.g. PC, KG, BOX." }, { name: "name", label: "Name", required: true }, { name: "decimals", label: "Decimal places", type: "integer", default: "0" }] },
	},

	// ── Pricing ─────────────────────────────────────────────────────────────
	"pricing/price-lists": {
		title: "Price lists",
		description: "Prices are dated rows: adding a price creates a new effective-dated row. Past rows are never edited.",
		path: "/pricing/price-lists",
		guard: { perm: "pricing.manage" },
		columns: [code, name(), { key: "currency", header: "Currency" }, { key: "is_default", header: "Default", kind: "bool" }, status],
		create: { guard: { perm: "pricing.manage" }, label: "New price list", fields: [{ name: "code", label: "Code", required: true }, { name: "name", label: "Name", required: true }, { name: "currency", label: "Currency", default: "PHP", required: true }] },
		detail: (r) => <PriceListItems list={r} />,
	},
	"pricing/promotions": {
		title: "Promotions",
		description: "Active and scheduled promotions. Rules are set up through the API for now.",
		path: "/pricing/promotions",
		guard: { anyPerm: ["pricing.manage", "pricing.promo_manage"] },
		columns: [name(), { key: "kind", header: "Kind", kind: "badge" }, { key: "starts_at", header: "Starts", kind: "datetime" }, { key: "ends_at", header: "Ends", kind: "datetime" }, status],
		filters: [{ key: "active_only", label: "Active only", type: "checkbox" }],
	},
	"pricing/discount-types": {
		title: "Discount types",
		description: "Manual and statutory discounts (Senior Citizen, PWD) available at the till.",
		path: "/pricing/discount-types",
		guard: { anyPerm: ["pricing.manage", "pricing.promo_manage"] },
		search: false,
		columns: [code, name(), { key: "kind", header: "Kind", kind: "badge" }, { key: "rate", header: "Rate" }, { key: "requires_id", header: "Captures ID", kind: "bool" }],
	},

	// ── Inventory ───────────────────────────────────────────────────────────
	"inventory/balances": {
		title: "Stock on hand",
		path: "/inventory/balances",
		guard: { perm: "inventory.view" },
		scopeParam: "location_id",
		search: false,
		columns: [{ key: "sku", header: "SKU", kind: "mono", render: (r) => r.sku ?? r.variant?.sku ?? r.variant_id }, { key: "name", header: "Item", render: (r) => r.name ?? r.variant?.name ?? "–" }, { key: "location_id", header: "Location", kind: "mono", render: (r) => r.location_code ?? r.location_id }, { key: "on_hand", header: "On hand", kind: "qty" }, { key: "reserved", header: "Reserved", kind: "qty" }, { key: "available", header: "Available", kind: "qty" }, { key: "avg_cost", header: "Cost", kind: "money" }],
		filters: [locationFilter, { key: "non_zero", label: "Non-zero only", type: "checkbox" }],
	},
	"inventory/movements": {
		title: "Movements",
		description: "The stock ledger. Rows are immutable; corrections are new rows.",
		path: "/inventory/movements",
		guard: { perm: "inventory.view" },
		scopeParam: "location_id",
		search: false,
		columns: [{ key: "occurred_at", header: "When", kind: "datetime", render: undefined }, { key: "sku", header: "SKU", kind: "mono", render: (r) => r.sku ?? r.variant_id }, { key: "doc_type", header: "Document", kind: "badge" }, { key: "qty_delta", header: "Change", kind: "qty", render: (r) => r.qty_delta ?? r.qty }, { key: "unit_cost", header: "Unit cost", kind: "money" }],
		filters: [locationFilter, { key: "doc_type", label: "Document type", type: "text" }, { key: "variant_id", label: "Item ID", type: "text" }, from, to],
	},
	"inventory/adjustments": {
		title: "Adjustments",
		path: "/inventory/adjustments",
		guard: { perm: "inventory.view" },
		scopeParam: "location_id",
		search: false,
		columns: [{ key: "doc_no", header: "Document", kind: "mono" }, { key: "location_id", header: "Location", kind: "mono" }, { key: "reason_code", header: "Reason", kind: "badge" }, status, created],
		filters: [{ key: "status", label: "Status", options: opt("draft", "posted", "reversed") }],
		create: { guard: { perm: "inventory.adjust" }, label: "New adjustment", fields: [{ name: "location_id", label: "Location", type: "lookup", lookup: LOCATIONS, required: true }, { name: "reason_code", label: "Reason", type: "lookup", lookup: REASONS, required: true }, { name: "notes", label: "Notes", type: "textarea" }] },
		document: { lineFields: line([{ name: "unit_cost", label: "Unit cost", type: "money" }]), lineColumns: lineCols([{ key: "unit_cost", header: "Unit cost", kind: "money" }]), postSummary: (r) => `Posting changes stock at ${r.location_name ?? "this location"}.` },
		actions: adjustPostLike("/inventory/adjustments"),
	},
	"inventory/transfers": {
		title: "Transfers",
		description: "Move stock between locations: draft → shipped → received.",
		path: "/inventory/transfers",
		guard: { perm: "inventory.view" },
		search: false,
		columns: [{ key: "doc_no", header: "Document", kind: "mono" }, { key: "from_location_id", header: "From", kind: "mono" }, { key: "to_location_id", header: "To", kind: "mono" }, status, created],
		filters: [{ key: "status", label: "Status", options: opt("draft", "shipped", "received", "cancelled") }],
		create: { guard: { perm: "inventory.transfer" }, label: "New transfer", fields: [{ name: "from_location_id", label: "From", type: "lookup", lookup: LOCATIONS, required: true }, { name: "to_location_id", label: "To", type: "lookup", lookup: LOCATIONS, required: true }, { name: "notes", label: "Notes", type: "textarea" }] },
		document: { lineFields: line(), lineColumns: lineCols([{ key: "received_qty", header: "Received", kind: "qty" }]), postSummary: () => "Shipping removes stock from the source location." },
		actions: [
			{ label: "Ship", primary: true, guard: { perm: "inventory.transfer" }, when: (r) => r.status === "draft", path: (r) => `/inventory/transfers/${r.id}/ship`, confirm: { title: "Ship this transfer?", notice: "Stock leaves the source location now." }, success: "Shipped." },
			{ label: "Receive", primary: true, guard: { perm: "inventory.transfer" }, when: (r) => ["shipped", "in_transit"].includes(String(r.status)), path: (r) => `/inventory/transfers/${r.id}/receive`, confirm: { title: "Receive all lines?", notice: "Stock is added at the destination. For a partial receipt, receive per line through the API." }, success: "Received." },
			{ label: "Cancel", destructive: true, guard: { perm: "inventory.transfer" }, when: (r) => r.status === "draft", path: (r) => `/inventory/transfers/${r.id}/cancel`, confirm: { title: "Cancel this transfer?" }, success: "Cancelled." },
		],
	},
	"inventory/counts": {
		title: "Counts",
		description: "Stock counts: create → start (freezes system quantity) → enter counts → submit → post.",
		path: "/inventory/counts",
		guard: { perm: "inventory.view" },
		scopeParam: "location_id",
		search: false,
		columns: [{ key: "doc_no", header: "Document", kind: "mono" }, { key: "location_id", header: "Location", kind: "mono" }, status, created],
		filters: [{ key: "status", label: "Status", options: opt("draft", "counting", "submitted", "posted", "cancelled") }],
		create: { guard: { perm: "inventory.count" }, label: "New count", fields: [{ name: "location_id", label: "Location", type: "lookup", lookup: LOCATIONS, required: true }, { name: "notes", label: "Notes", type: "textarea" }] },
		actions: [
			{ label: "Start count", primary: true, guard: { perm: "inventory.count" }, when: (r) => r.status === "draft", path: (r) => `/inventory/counts/${r.id}/start`, confirm: { title: "Start counting?", notice: "System quantities are frozen as of now." }, success: "Count started." },
			{ label: "Submit", primary: true, guard: { perm: "inventory.count" }, when: (r) => r.status === "counting", path: (r) => `/inventory/counts/${r.id}/submit`, confirm: { title: "Submit this count?" }, success: "Submitted." },
			{ label: "Post", primary: true, guard: { perm: "inventory.count" }, when: (r) => r.status === "submitted", path: (r) => `/inventory/counts/${r.id}/post`, confirm: { title: "Post this count?", notice: "Variances adjust stock and the count is locked." }, success: "Posted." },
			{ label: "Cancel", destructive: true, guard: { perm: "inventory.count" }, when: (r) => ["draft", "counting", "submitted"].includes(String(r.status)), path: (r) => `/inventory/counts/${r.id}/cancel`, confirm: { title: "Cancel this count?" }, success: "Cancelled." },
		],
		detail: (r) => <CountEntries count={r} />,
	},
	"inventory/reservations": {
		title: "Reservations",
		description: "Stock held for a customer or order. Reserved quantity is excluded from available.",
		path: "/inventory/reservations",
		guard: { perm: "inventory.view" },
		scopeParam: "location_id",
		search: false,
		columns: [{ key: "variant_id", header: "Item", kind: "mono" }, { key: "location_id", header: "Location", kind: "mono" }, { key: "qty", header: "Qty", kind: "qty" }, { key: "expires_at", header: "Expires", kind: "datetime" }, status],
		create: { guard: { perm: "inventory.adjust" }, label: "Reserve stock", fields: [{ name: "location_id", label: "Location", type: "lookup", lookup: LOCATIONS, required: true }, { name: "variant_id", label: "Item", type: "variant", required: true }, { name: "qty", label: "Qty", type: "qty", required: true }, { name: "reference", label: "Reference" }] },
		actions: [{ label: "Release", guard: { perm: "inventory.adjust" }, when: (r) => r.status === "active" || r.status === "open", path: (r) => `/inventory/reservations/${r.id}/release`, confirm: { title: "Release this reservation?" }, success: "Released." }],
	},
	"inventory/replenishment": {
		title: "Replenishment",
		description: "Items at or below their reorder point. Turn these into draft purchase orders from Suggested orders.",
		path: "/inventory/replenishment-status",
		guard: { perm: "inventory.view" },
		scopeParam: "location_id",
		search: false,
		columns: [{ key: "sku", header: "SKU", kind: "mono", render: (r) => r.sku ?? r.variant_id }, { key: "name", header: "Item", render: (r) => r.name ?? "–" }, { key: "on_hand", header: "On hand", kind: "qty" }, { key: "reorder_point", header: "Reorder point", kind: "qty" }, { key: "suggested_qty", header: "Suggested", kind: "qty" }],
		filters: [locationFilter],
	},
	"inventory/lots": {
		title: "Lots & expiry",
		path: "/inventory/lots",
		guard: { perm: "inventory.view", module: "lot_tracking" },
		search: false,
		columns: [{ key: "lot_no", header: "Lot", kind: "mono" }, { key: "variant_id", header: "Item", kind: "mono" }, { key: "expiry_date", header: "Expires", kind: "date" }, status],
		filters: [{ key: "status", label: "Status", options: opt("available", "quarantined", "expired") }],
		create: { guard: { perm: "inventory.adjust" }, label: "Add lot", fields: [{ name: "variant_id", label: "Item", type: "variant", required: true }, { name: "lot_no", label: "Lot number", required: true }, { name: "expiry_date", label: "Expiry date", type: "date" }] },
		actions: [
			{ label: "Quarantine", destructive: true, guard: { perm: "inventory.adjust" }, when: (r) => r.status !== "quarantined", method: "PATCH", path: (r) => `/inventory/lots/${r.id}/status`, body: () => ({ status: "quarantined" }), confirm: { title: "Quarantine this lot?", notice: "Quarantined stock can't be sold." }, success: "Lot quarantined." },
			{ label: "Release", guard: { perm: "inventory.adjust" }, when: (r) => r.status === "quarantined", method: "PATCH", path: (r) => `/inventory/lots/${r.id}/status`, body: () => ({ status: "available" }), confirm: { title: "Release from quarantine?" }, success: "Lot released." },
		],
	},
	"inventory/serials": {
		title: "Serial numbers",
		path: "/inventory/serials",
		guard: { perm: "inventory.view", module: "serial_tracking" },
		columns: [{ key: "serial_no", header: "Serial", kind: "mono" }, { key: "variant_id", header: "Item", kind: "mono" }, { key: "location_id", header: "Location", kind: "mono" }, status],
	},
	"inventory/reason-codes": {
		title: "Reason codes",
		path: "/inventory/reason-codes",
		guard: { perm: "inventory.view" },
		search: false,
		columns: [code, name(), { key: "direction", header: "Direction", kind: "badge" }],
		create: { guard: { perm: "inventory.adjust" }, label: "Add reason code", fields: [{ name: "code", label: "Code", required: true }, { name: "name", label: "Name", required: true }, { name: "direction", label: "Direction", type: "select", options: opt("increase", "decrease", "either") }] },
	},

	// ── Purchasing ──────────────────────────────────────────────────────────
	"purchasing/suppliers": {
		title: "Suppliers",
		path: "/purchasing/suppliers",
		guard: { perm: "purchasing.manage" },
		columns: [code, name(), { key: "email", header: "Email" }, { key: "phone", header: "Phone" }, status],
		create: { guard: { perm: "purchasing.manage" }, label: "New supplier", fields: [{ name: "code", label: "Code", required: true }, { name: "name", label: "Name", required: true }, { name: "email", label: "Email", type: "email" }, { name: "phone", label: "Phone" }, { name: "payment_terms_days", label: "Payment terms (days)", type: "integer" }] },
		edit: { guard: { perm: "purchasing.manage" }, path: (r) => `/purchasing/suppliers/${r.id}`, fields: [{ name: "name", label: "Name", required: true }, { name: "email", label: "Email", type: "email" }, { name: "phone", label: "Phone" }, { name: "payment_terms_days", label: "Payment terms (days)", type: "integer" }] },
	},
	"purchasing/supplier-items": {
		title: "Supplier items",
		description: "What each supplier sells us, at what cost, with minimum order and pack size.",
		path: "/purchasing/supplier-items",
		guard: { perm: "purchasing.manage" },
		search: false,
		columns: [{ key: "supplier_id", header: "Supplier", kind: "mono" }, { key: "variant_id", header: "Item", kind: "mono" }, { key: "cost", header: "Cost", kind: "money" }, { key: "moq", header: "MOQ", kind: "qty" }, { key: "pack_multiple", header: "Pack of", kind: "qty" }, { key: "is_preferred", header: "Preferred", kind: "bool" }],
		filters: [{ key: "supplier_id", label: "Supplier", lookup: SUPPLIERS }],
		create: { guard: { perm: "purchasing.manage" }, label: "Add supplier item", fields: [{ name: "supplier_id", label: "Supplier", type: "lookup", lookup: SUPPLIERS, required: true }, { name: "variant_id", label: "Item", type: "variant", required: true }, { name: "cost", label: "Cost", type: "money", required: true }, { name: "moq", label: "Minimum order qty", type: "qty" }, { name: "pack_multiple", label: "Pack multiple", type: "qty" }, { name: "is_preferred", label: "Preferred supplier", type: "checkbox" }] },
	},
	"purchasing/purchase-orders": {
		title: "Purchase orders",
		path: "/purchasing/purchase-orders",
		guard: { anyPerm: ["purchasing.manage", "purchasing.approve", "purchasing.receive"] },
		search: false,
		columns: [{ key: "doc_no", header: "PO", kind: "mono" }, { key: "supplier_id", header: "Supplier", kind: "mono", render: (r) => r.supplier_name ?? r.supplier_id }, { key: "expected_date", header: "Expected", kind: "date" }, { key: "total", header: "Total", kind: "money" }, status],
		filters: [{ key: "status", label: "Status", options: opt("draft", "approved", "partially_received", "received", "closed", "cancelled") }, { key: "supplier_id", label: "Supplier", lookup: SUPPLIERS }],
		create: { guard: { perm: "purchasing.manage" }, label: "New purchase order", fields: [{ name: "supplier_id", label: "Supplier", type: "lookup", lookup: SUPPLIERS, required: true }, { name: "location_id", label: "Deliver to", type: "lookup", lookup: LOCATIONS, required: true }, { name: "expected_date", label: "Expected date", type: "date" }, { name: "notes", label: "Notes", type: "textarea" }] },
		document: { lineFields: line([{ name: "unit_cost", label: "Unit cost", type: "money", required: true }]), lineColumns: lineCols([{ key: "unit_cost", header: "Unit cost", kind: "money" }, { key: "received_qty", header: "Received", kind: "qty" }]), postSummary: () => "Approving sends this order to the supplier." },
		actions: [
			{ label: "Approve", primary: true, guard: { perm: "purchasing.approve" }, when: (r) => r.status === "draft", path: (r) => `/purchasing/purchase-orders/${r.id}/approve`, confirm: { title: "Approve this purchase order?", notice: "Approved orders can be received against." }, success: "Approved." },
			{ label: "Close", guard: { perm: "purchasing.manage" }, when: (r) => ["approved", "partially_received", "received"].includes(String(r.status)), path: (r) => `/purchasing/purchase-orders/${r.id}/close`, confirm: { title: "Close this purchase order?", notice: "Nothing more can be received against it." }, success: "Closed." },
		],
	},
	"purchasing/goods-receipts": {
		title: "Goods receipts",
		path: "/purchasing/goods-receipts",
		guard: { anyPerm: ["purchasing.receive", "purchasing.manage"] },
		search: false,
		columns: [{ key: "doc_no", header: "Receipt", kind: "mono" }, { key: "po_id", header: "PO", kind: "mono" }, { key: "location_id", header: "Location", kind: "mono" }, status, created],
		filters: [{ key: "status", label: "Status", options: opt("draft", "posted", "reversed") }],
		create: { guard: { perm: "purchasing.receive" }, label: "Receive goods", fields: [{ name: "po_id", label: "Purchase order", type: "lookup", lookup: { path: "/purchasing/purchase-orders", params: { status: "approved" }, label: (r) => String(r.doc_no ?? r.id) } }, { name: "location_id", label: "Location", type: "lookup", lookup: LOCATIONS, required: true }, { name: "supplier_id", label: "Supplier", type: "lookup", lookup: SUPPLIERS }, { name: "notes", label: "Notes", type: "textarea" }] },
		document: { postOnCreate: true, lineFields: line([{ name: "unit_cost", label: "Unit cost", type: "money" }, { name: "lot_no", label: "Lot no.", module: "lot_tracking" }, { name: "expiry_date", label: "Expiry", type: "date", module: "lot_tracking" }]), lineColumns: lineCols([{ key: "unit_cost", header: "Unit cost", kind: "money" }, { key: "lot_no", header: "Lot", kind: "mono" }]), postSummary: (r) => `Posting adds the received quantities to stock${r.location_name ? ` at ${r.location_name}` : ""}.` },
		actions: [{ label: "Post", primary: true, guard: { perm: "purchasing.receive" }, when: (r) => r.status === "draft", path: (r) => `/purchasing/goods-receipts/${r.id}/post`, confirm: { title: "Post this receipt?", notice: "Stock is added and the receipt is locked." }, success: "Posted." }],
	},
	"purchasing/supplier-returns": {
		title: "Supplier returns",
		path: "/purchasing/supplier-returns",
		guard: { anyPerm: ["purchasing.manage", "purchasing.receive"] },
		search: false,
		columns: [{ key: "doc_no", header: "Return", kind: "mono" }, { key: "supplier_id", header: "Supplier", kind: "mono" }, { key: "location_id", header: "Location", kind: "mono" }, status, created],
		create: { guard: { perm: "purchasing.manage" }, label: "New supplier return", fields: [{ name: "supplier_id", label: "Supplier", type: "lookup", lookup: SUPPLIERS, required: true }, { name: "location_id", label: "Location", type: "lookup", lookup: LOCATIONS, required: true }, { name: "reason", label: "Reason", type: "textarea" }] },
		document: { lineFields: line([{ name: "unit_cost", label: "Unit cost", type: "money" }]), lineColumns: lineCols([{ key: "unit_cost", header: "Unit cost", kind: "money" }]), postSummary: () => "Posting removes the returned items from stock." },
		actions: [{ label: "Post", primary: true, guard: { perm: "purchasing.manage" }, when: (r) => r.status === "draft", path: (r) => `/purchasing/supplier-returns/${r.id}/post`, confirm: { title: "Post this return?", notice: "Stock is removed and the document is locked." }, success: "Posted." }],
	},
	"purchasing/intercompany": {
		title: "Inter-company documents",
		path: "/purchasing/intercompany-documents",
		guard: { module: "franchise" },
		search: false,
		columns: [{ key: "doc_no", header: "Document", kind: "mono" }, { key: "from_entity", header: "From" }, { key: "to_entity", header: "To" }, { key: "total", header: "Total", kind: "money" }, status, created],
	},
	"purchasing/franchise-royalty": {
		title: "Franchise sales basis",
		description: "Sales that count towards franchise royalty.",
		path: "/purchasing/franchise-sales-basis",
		guard: { module: "franchise" },
		search: false,
		columns: [{ key: "legal_entity_id", header: "Franchisee", kind: "mono" }, { key: "business_date", header: "Date", kind: "date" }, { key: "net_sales", header: "Net sales", kind: "money" }, { key: "royalty", header: "Royalty", kind: "money" }],
		filters: [from, to],
	},

	// ── Customers ───────────────────────────────────────────────────────────
	customers: {
		title: "Customers",
		path: "/crm/customers",
		guard: { perm: "crm.view" },
		columns: [{ key: "code", header: "Code", kind: "mono" }, { key: "name", header: "Name", render: (r) => r.name ?? r.full_name ?? [r.first_name, r.last_name].filter(Boolean).join(" ") }, { key: "email", header: "Email" }, { key: "phone", header: "Phone" }, status],
		create: { guard: { perm: "crm.manage" }, label: "New customer", fields: [{ name: "name", label: "Full name", required: true }, { name: "email", label: "Email", type: "email" }, { name: "phone", label: "Phone" }, { name: "customer_group_id", label: "Group", type: "lookup", lookup: { path: "/crm/customer-groups" } }] },
		edit: { guard: { perm: "crm.manage" }, path: (r) => `/crm/customers/${r.id}`, fields: [{ name: "name", label: "Full name", required: true }, { name: "email", label: "Email", type: "email" }, { name: "phone", label: "Phone" }, { name: "customer_group_id", label: "Group", type: "lookup", lookup: { path: "/crm/customer-groups" } }] },
		actions: [
			{
				label: "Anonymize",
				destructive: true,
				guard: { perm: "crm.manage" },
				when: (r) => r.status !== "anonymized",
				path: (r) => `/crm/customers/${r.id}/anonymize`,
				confirm: { title: "Anonymize this customer?", notice: "Personal details are permanently erased. Sales history stays, without the person's name. This cannot be undone.", typeToConfirm: (r) => String(r.name ?? r.full_name ?? r.code ?? r.id) },
				success: "Customer anonymized.",
			},
		],
	},
	"customers/groups": {
		title: "Customer groups",
		path: "/crm/customer-groups",
		guard: { perm: "crm.view" },
		search: false,
		columns: [code, name(), { key: "description", header: "Description" }],
		create: { guard: { perm: "crm.manage" }, label: "New group", fields: [{ name: "code", label: "Code", required: true }, { name: "name", label: "Name", required: true }, { name: "description", label: "Description" }] },
	},
	"customers/loyalty": {
		title: "Loyalty programs",
		path: "/loyalty/programs",
		guard: { perm: "crm.view", module: "loyalty" },
		search: false,
		columns: [code, name(), { key: "earn_rate", header: "Earn rate" }, { key: "is_active", header: "Active", kind: "bool" }],
		create: { guard: { perm: "loyalty.manage" }, label: "New program", fields: [{ name: "name", label: "Name", required: true }, { name: "earn_rate", label: "Points per ₱1", type: "number", asString: true }, { name: "redeem_value", label: "Peso value per point", type: "money" }] },
		toolbar: undefined,
		actions: [{ label: "Expire points now", guard: { perm: "loyalty.manage" }, path: () => "/loyalty/expire", confirm: { title: "Expire points now?", notice: "Points past their expiry date are removed from every account." }, success: "Expiry run started." }],
	},
	"customers/gift-cards": {
		title: "Gift cards & store credit",
		path: "/stored-value/accounts",
		guard: { perm: "stored_value.manage" },
		search: "account_no",
		columns: [{ key: "account_no", header: "Card no.", kind: "mono" }, { key: "kind", header: "Type", kind: "badge", render: undefined }, { key: "balance", header: "Balance", kind: "money" }, status, created],
		create: {
			guard: { perm: "stored_value.manage" },
			label: "Issue card",
			title: "Issue a gift card or store credit",
			fields: [{ name: "kind", label: "Type", type: "select", options: opt("gift_card", "store_credit"), required: true, default: "gift_card" }, { name: "customer_id", label: "Customer", type: "text", helper: "Optional. Customer ID for store credit." }, { name: "initial_amount", label: "Amount", type: "money", required: true }],
			secret: (res) => (res.account_no ? { title: "Card issued", label: "Card number", value: String(res.account_no), note: "Print or copy the card number now. It is shown once, here." } : undefined),
		},
		actions: [
			{ label: "Load", primary: true, guard: { perm: "stored_value.manage" }, when: (r) => r.status === "active", path: (r) => `/stored-value/accounts/${r.id}/load`, inputs: [{ name: "amount", label: "Amount to load", type: "money", required: true }], body: (_r, i) => ({ amount: i.amount }), success: "Loaded." },
			{ label: "Adjust", guard: { perm: "stored_value.manage" }, when: (r) => r.status === "active", path: (r) => `/stored-value/accounts/${r.id}/adjust`, inputs: [{ name: "amount", label: "Amount (negative to deduct)", type: "number", asString: true, required: true }, { name: "reason", label: "Reason", required: true }], body: (_r, i) => ({ amount: String(i.amount), reason: i.reason }), success: "Adjusted." },
			{ label: "Block", destructive: true, guard: { perm: "stored_value.manage" }, when: (r) => r.status === "active", method: "PATCH", path: (r) => `/stored-value/accounts/${r.id}/status`, body: () => ({ status: "blocked" }), confirm: { title: "Block this card?", notice: "It can't be used until it is unblocked." }, success: "Blocked." },
		],
	},

	// ── F&B ─────────────────────────────────────────────────────────────────
	"fnb/areas": {
		title: "Dining areas",
		path: "/fnb/areas",
		guard: { perm: "fnb.manage", module: "fnb" },
		scopeParam: "location_id",
		search: false,
		columns: [code, name(), { key: "location_id", header: "Location", kind: "mono" }],
		create: { guard: { perm: "fnb.manage" }, label: "Add area", fields: [{ name: "location_id", label: "Location", type: "lookup", lookup: LOCATIONS, required: true }, { name: "code", label: "Code", required: true }, { name: "name", label: "Name", required: true }] },
	},
	"fnb/tables": {
		title: "Tables",
		path: "/fnb/tables",
		guard: { perm: "fnb.manage", module: "fnb" },
		scopeParam: "location_id",
		search: false,
		columns: [code, { key: "area_id", header: "Area", kind: "mono" }, { key: "seats", header: "Seats" }, { key: "pos_x", header: "X" }, { key: "pos_y", header: "Y" }, status],
		filters: [locationFilter],
		create: { guard: { perm: "fnb.manage" }, label: "Add table", fields: [{ name: "location_id", label: "Location", type: "lookup", lookup: LOCATIONS, required: true }, { name: "area_id", label: "Area", type: "lookup", lookup: { path: "/fnb/areas" }, required: true }, { name: "code", label: "Table code", required: true }, { name: "seats", label: "Seats", type: "integer", default: "4" }, { name: "pos_x", label: "Floor X", type: "integer", default: "0" }, { name: "pos_y", label: "Floor Y", type: "integer", default: "0" }] },
		actions: [
			{ label: "Mark available", guard: { perm: "fnb.serve" }, method: "PATCH", path: (r) => `/fnb/tables/${r.id}/status`, body: () => ({ status: "available" }), success: "Table available." },
			{ label: "Mark dirty", guard: { perm: "fnb.serve" }, method: "PATCH", path: (r) => `/fnb/tables/${r.id}/status`, body: () => ({ status: "dirty" }), success: "Table marked dirty." },
		],
	},
	"fnb/stations": {
		title: "Kitchen stations",
		description: "Where tickets are routed: kitchen, bar, pastry.",
		path: "/fnb/stations",
		guard: { perm: "fnb.manage", module: "fnb" },
		scopeParam: "location_id",
		search: false,
		columns: [code, name(), { key: "location_id", header: "Location", kind: "mono" }],
		create: { guard: { perm: "fnb.manage" }, label: "Add station", fields: [{ name: "location_id", label: "Location", type: "lookup", lookup: LOCATIONS, required: true }, { name: "code", label: "Code", required: true }, { name: "name", label: "Name", required: true }] },
	},
	"fnb/reservations": {
		title: "Reservations",
		path: "/fnb/reservations",
		guard: { anyPerm: ["fnb.serve", "fnb.manage"], module: "fnb" },
		scopeParam: "location_id",
		search: false,
		columns: [{ key: "reserved_at", header: "When", kind: "datetime", render: (r) => r.reserved_at ?? r.starts_at }, { key: "guest_name", header: "Guest", render: (r) => r.guest_name ?? r.name }, { key: "party_size", header: "Party" }, { key: "table_id", header: "Table", kind: "mono" }, status],
		filters: [{ key: "date", label: "Date", type: "date" }],
		create: { guard: { perm: "fnb.serve" }, label: "New reservation", fields: [{ name: "location_id", label: "Location", type: "lookup", lookup: LOCATIONS, required: true }, { name: "guest_name", label: "Guest name", required: true }, { name: "party_size", label: "Party size", type: "integer", required: true }, { name: "reserved_at", label: "Date and time (ISO)", required: true, placeholder: "2026-11-27T19:00:00+08:00" }, { name: "table_id", label: "Table", type: "lookup", lookup: { path: "/fnb/tables", label: (r) => String(r.code) } }, { name: "phone", label: "Phone" }] },
		actions: [
			{ label: "Seat", primary: true, guard: { perm: "fnb.serve" }, when: (r) => ["booked", "confirmed", "pending"].includes(String(r.status)), path: (r) => `/fnb/reservations/${r.id}/seat`, confirm: { title: "Seat this party?", notice: "A tab opens on their table." }, success: "Seated." },
			{ label: "Cancel reservation", destructive: true, guard: { perm: "fnb.serve" }, when: (r) => ["booked", "confirmed", "pending"].includes(String(r.status)), method: "PATCH", path: (r) => `/fnb/reservations/${r.id}/status`, body: () => ({ status: "cancelled" }), confirm: { title: "Cancel this reservation?" }, success: "Cancelled." },
		],
	},

	// ── Reports ─────────────────────────────────────────────────────────────
	"reports/daily-sales": {
		title: "Daily sales",
		description: "Refreshed hourly by the worker. Use Refresh data to recompute a date range now.",
		path: "/reports/daily-sales",
		guard: { perm: "reports.view" },
		scopeParam: "location_id",
		search: false,
		columns: [{ key: "business_date", header: "Business date", kind: "date" }, { key: "group", header: "Group", render: (r) => r.location_name ?? r.group_key ?? r.location_id ?? "All" }, { key: "tickets", header: "Tickets" }, { key: "net_sales", header: "Net sales", kind: "money" }, { key: "gross_sales", header: "Gross", kind: "money" }, { key: "discounts", header: "Discounts", kind: "money" }, { key: "tax", header: "VAT", kind: "money" }],
		filters: [from, to, { key: "group_by", label: "Group by", options: opt("location", "terminal", "category", "hour") }],
		toolbar: <ReportRefresh />,
	},
	"reports/daily-tenders": {
		title: "Daily tenders",
		path: "/reports/daily-tenders",
		guard: { perm: "reports.view" },
		scopeParam: "location_id",
		search: false,
		columns: [{ key: "business_date", header: "Business date", kind: "date" }, { key: "tender", header: "Tender", render: (r) => r.tender_name ?? r.tender_code ?? r.tender_type_id }, { key: "count", header: "Payments" }, { key: "amount", header: "Amount", kind: "money" }],
		filters: [from, to],
		toolbar: <ReportRefresh />,
	},
	"reports/stock-snapshot": {
		title: "Stock snapshot",
		path: "/reports/stock-snapshot",
		guard: { perm: "reports.view" },
		scopeParam: "location_id",
		search: false,
		columns: [{ key: "snapshot_date", header: "Date", kind: "date", render: (r) => r.snapshot_date ?? r.business_date }, { key: "sku", header: "SKU", kind: "mono", render: (r) => r.sku ?? r.variant_id }, { key: "on_hand", header: "On hand", kind: "qty" }, { key: "value", header: "Value", kind: "money" }],
		filters: [from, to],
	},

	// ── Organisation ────────────────────────────────────────────────────────
	"organisation/legal-entities": {
		title: "Legal entities",
		description: "Companies and franchisees. Each carries its own TIN and VAT registration.",
		path: "/org/legal-entities",
		guard: { perm: "org.manage" },
		search: false,
		columns: [code, name(), { key: "kind", header: "Type", kind: "badge", render: undefined }, { key: "tin", header: "TIN", kind: "mono" }, { key: "vat_registered", header: "VAT", kind: "bool" }],
		create: { guard: { perm: "org.manage" }, label: "Add legal entity", fields: [{ name: "code", label: "Code", required: true }, { name: "name", label: "Name", required: true }, { name: "kind", label: "Type", type: "select", options: opt("company", "franchise"), required: true, default: "company" }, { name: "tin", label: "TIN" }, { name: "vat_registered", label: "VAT registered", type: "checkbox" }] },
	},
	"organisation/locations": {
		title: "Locations",
		path: "/org/locations",
		guard: { perm: "org.manage" },
		columns: [code, name(), { key: "type", header: "Type", kind: "badge", render: (r) => r.type ?? r.location_type }, { key: "timezone", header: "Timezone" }, status],
		create: { guard: { perm: "org.manage" }, label: "Add location", fields: [{ name: "code", label: "Code", required: true }, { name: "name", label: "Name", required: true }, { name: "type", label: "Type", type: "select", options: opt("store", "warehouse"), required: true, default: "store" }, { name: "timezone", label: "Timezone", default: "Asia/Manila", required: true }, { name: "legal_entity_id", label: "Legal entity", type: "lookup", lookup: { path: "/org/legal-entities" }, required: true }, { name: "address", label: "Address", type: "textarea" }] },
		edit: { guard: { perm: "org.manage" }, path: (r) => `/org/locations/${r.id}`, fields: [{ name: "name", label: "Name", required: true }, { name: "timezone", label: "Timezone", required: true }, { name: "address", label: "Address", type: "textarea" }] },
	},
	"organisation/document-sequences": {
		title: "Document sequences",
		description: "Gapless numbering, plus the offline receipt blocks reserved per terminal. Audit-sensitive: read-only here.",
		path: "/org/document-sequences",
		guard: { perm: "org.manage" },
		search: false,
		columns: [code, { key: "doc_type", header: "Document" }, { key: "prefix", header: "Prefix" }, { key: "next_number", header: "Next number" }],
	},

	// ── Access ──────────────────────────────────────────────────────────────
	"access/roles": {
		title: "Roles",
		description: "Open a role to change which permissions it grants.",
		path: "/iam/roles",
		guard: { perm: "iam.manage" },
		search: false,
		columns: [code, name(), { key: "description", header: "Description" }, { key: "is_system", header: "Built-in", kind: "bool" }],
		create: { guard: { perm: "iam.manage" }, label: "New role", fields: [{ name: "code", label: "Code", required: true }, { name: "name", label: "Name", required: true }, { name: "description", label: "Description" }] },
		detail: (r) => <RolePermissions role={r} />,
	},
	"access/users": {
		title: "Users",
		description: "People in this organisation. Add staff, give them roles scoped to part of the org tree, and set their POS PIN.",
		path: "/iam/memberships",
		guard: { perm: "iam.manage" },
		locked: (r) => !!r.is_platform_support,
		columns: [
			{ key: "name", header: "User", render: (r) => (<span className="inline-flex items-center gap-2">{r.display_name ?? r.full_name ?? r.user?.full_name ?? r.user?.email ?? r.email ?? r.id}{r.is_platform_support && <Badge tone="info" size="sm">Support</Badge>}</span>), csv: (r) => r.display_name ?? r.email },
			{ key: "email", header: "Email", render: (r) => r.email ?? r.user?.email },
			{ key: "employee_code", header: "Employee code", kind: "mono" },
			{ key: "has_pin", header: "POS PIN", kind: "bool" },
			status,
		],
		create: {
			guard: { perm: "iam.manage" },
			label: "Add staff",
			title: "Add a staff member",
			fields: [
				{ name: "email", label: "Email", type: "email", required: true, helper: "A new email creates the person and a temporary password. An existing person keeps their password." },
				{ name: "display_name", label: "Name", required: true },
				{ name: "employee_code", label: "Employee code", helper: "Used with the PIN to sign in at the till." },
				{ name: "default_location_id", label: "Default location", type: "lookup", lookup: LOCATIONS },
				{ name: "role_id", label: "Role", type: "lookup", lookup: { path: "/iam/roles" }, required: true, helper: "You can only grant roles whose permissions you hold yourself." },
				{ name: "org_unit_id", label: "Role applies to", type: "lookup", lookup: { path: "/org/units" }, helper: "Leave blank for the whole organisation." },
			],
			build: (v) => {
				const { role_id, org_unit_id, ...rest } = v;
				return { ...rest, roles: [{ role_id, ...(org_unit_id && { org_unit_id }) }] };
			},
			secret: (res) => (res.temporary_password ? { title: "Staff member added", label: "Temporary password", value: String(res.temporary_password), note: "Shown once. Share it with them securely; they should change it at first sign-in." } : undefined),
		},
		edit: { guard: { perm: "iam.manage" }, path: (r) => `/iam/memberships/${r.id}`, fields: [{ name: "display_name", label: "Name" }, { name: "employee_code", label: "Employee code" }, { name: "default_location_id", label: "Default location", type: "lookup", lookup: LOCATIONS }, { name: "status", label: "Status", type: "select", options: opt("active", "suspended") }] },
		detail: (r) => (r.is_platform_support ? <p className="rounded-lg bg-blue-50 p-3 text-sm text-blue-800">Time-boxed access for the platform support team. It cannot be edited here and ends by itself.</p> : (<><MembershipRoles membership={r} /><PinPanel membership={r} /></>)),
	},

	// ── Integrations ────────────────────────────────────────────────────────
	"integrations/webhooks": {
		title: "Webhooks",
		description: "Sends events to your systems. The signing secret is shown once, when created or rotated.",
		path: "/integration/webhooks",
		guard: { perm: "integration.manage" },
		search: false,
		columns: [{ key: "url", header: "URL" }, { key: "events", header: "Events", render: (r) => (Array.isArray(r.events) ? r.events.join(", ") : "–") }, { key: "is_active", header: "Active", kind: "bool" }],
		create: {
			guard: { perm: "integration.manage" },
			label: "Add webhook",
			fields: [{ name: "url", label: "Endpoint URL", required: true, placeholder: "https://example.com/hooks/pos" }, { name: "events", label: "Events (JSON list)", type: "json", default: '["sale.completed"]', required: true }],
			secret: (res) => (res.secret ? { title: "Webhook created", label: "Signing secret", value: String(res.secret) } : undefined),
		},
		edit: { guard: { perm: "integration.manage" }, path: (r) => `/integration/webhooks/${r.id}`, fields: [{ name: "url", label: "Endpoint URL", required: true }, { name: "events", label: "Events (JSON list)", type: "json" }, { name: "is_active", label: "Active", type: "checkbox" }] },
		actions: [
			{ label: "Rotate secret", guard: { perm: "integration.manage" }, path: (r) => `/integration/webhooks/${r.id}/rotate-secret`, confirm: { title: "Rotate the signing secret?", notice: "The old secret stops working immediately. Update your receiver with the new one." }, success: "Secret rotated." },
			{ label: "Delete", destructive: true, guard: { perm: "integration.manage" }, method: "DELETE", path: (r) => `/integration/webhooks/${r.id}`, confirm: { title: "Delete this webhook?", notice: "Events stop being delivered to this URL." }, success: "Webhook deleted." },
		],
		actionSecret: (label, res) => (label === "Rotate secret" && res.secret ? { title: "New signing secret", label: "Signing secret", value: String(res.secret) } : undefined),
		detail: (r) => <WebhookDeliveries webhook={r} />,
	},
	"integrations/external-ids": {
		title: "External IDs",
		description: "Links between our records and IDs in other systems.",
		path: "/integration/external-refs",
		guard: { perm: "integration.manage" },
		search: false,
		columns: [{ key: "entity_type", header: "Entity" }, { key: "entity_id", header: "Our ID", kind: "mono" }, { key: "system", header: "System", render: (r) => r.system ?? r.source }, { key: "external_id", header: "External ID", kind: "mono" }],
		filters: [{ key: "entity_type", label: "Entity", type: "text" }],
	},

	// ── Audit ───────────────────────────────────────────────────────────────
	"audit/logs": {
		title: "Audit log",
		description: "Who changed what, from which terminal. Open a row to see the old and new values.",
		path: "/audit/logs",
		guard: { perm: "audit.view" },
		search: false,
		columns: [{ key: "created_at", header: "When", kind: "datetime" }, { key: "action", header: "Action", kind: "badge" }, { key: "entity_type", header: "Entity" }, { key: "entity_id", header: "Entity ID", kind: "mono" }, { key: "user", header: "User", render: (r) => r.user_email ?? r.user_id }, { key: "terminal_id", header: "Terminal", kind: "mono" }],
		filters: [{ key: "entity_type", label: "Entity type", type: "text" }, { key: "entity_id", label: "Entity ID", type: "text" }, from, to],
		rowLabel: (r) => `${r.action ?? "change"} · ${r.entity_type ?? ""}`,
		detail: (r) => <AuditDiff row={r} />,
	},
	"audit/events": {
		title: "Business events",
		description: "Domain events the system emitted (sales, stock, F&B).",
		path: "/audit/business-events",
		guard: { perm: "audit.view" },
		search: false,
		columns: [{ key: "created_at", header: "When", kind: "datetime" }, { key: "event_type", header: "Event", kind: "badge", render: (r) => r.event_type ?? r.type }, { key: "aggregate_id", header: "Record", kind: "mono" }, status],
		filters: [{ key: "event_type", label: "Event", type: "text" }, from, to],
	},
};

// shared/auth/permissions.ts — permission keys (iam.permissions) grouped by
// area, for the role matrix and typo-proof checks. Frontend-Build.md §4.1.
export const PERMISSION_AREAS: { area: string; permissions: string[] }[] = [
	{ area: "Org / settings", permissions: ["org.manage", "org.policy_manage"] },
	{ area: "IAM", permissions: ["iam.manage"] },
	{ area: "Catalog", permissions: ["catalog.view", "catalog.manage"] },
	{ area: "Pricing", permissions: ["pricing.manage", "pricing.promo_manage"] },
	{ area: "Inventory", permissions: ["inventory.view", "inventory.adjust", "inventory.transfer", "inventory.count"] },
	{ area: "CRM", permissions: ["crm.view", "crm.manage"] },
	{
		area: "Sales / POS",
		permissions: ["sales.sell", "sales.view", "sales.void", "sales.refund", "sales.discount_manual", "sales.price_override", "sales.setup"],
	},
	{ area: "Cash / fiscal", permissions: ["cash.open_close", "cash.pay_in_out", "fiscal.reading"] },
	{ area: "Purchasing", permissions: ["purchasing.manage", "purchasing.approve", "purchasing.receive"] },
	{ area: "Loyalty / stored value", permissions: ["loyalty.manage", "stored_value.manage"] },
	{ area: "F&B", permissions: ["fnb.serve", "fnb.kitchen", "fnb.manage"] },
	{ area: "Integration / audit / reports", permissions: ["integration.manage", "audit.view", "reports.view"] },
];

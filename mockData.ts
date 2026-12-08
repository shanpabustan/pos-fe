// mockData.ts — sample data for the template's example pages (dashboard, staff).
// Replace these with real API calls when you wire up a backend
// (README → "Calling APIs"). Icons are stored as components, not strings,
// so they can be rendered directly.
import { CircleAlert, Clock, HandCoins, Percent, type LucideIcon } from "lucide-react";

// ── Signed-in user ───────────────────────────────────────────────────────────

export interface UserProfile {
	name: string;
	handle: string;
	role: string;
	institution: string;
	birthday: string;
	gender: string;
	contact: string;
	staffId: string;
	branch: string;
	status: string;
	email: string;
}

export const USER_MOCK: UserProfile = {
	name: "John Dela Cruz",
	handle: "@202309-46832",
	role: "System Admin",
	institution: "Bakawan Data Analytics, Inc.",
	birthday: "1997-09-20",
	gender: "Male",
	contact: "09569549748",
	staffId: "202508-78900",
	branch: "Head Office",
	status: "Active",
	email: "john.delacruz@bakawan.ph",
};

export const UNREAD_NOTIFICATIONS = 3;

// ── Dashboard ────────────────────────────────────────────────────────────────

export interface DashboardStat {
	id: string;
	label: string;
	value: string;
	change: string;
	/** Whether the change is good news (green) or bad news (red). */
	positive: boolean;
	note: string;
	icon: LucideIcon;
	tone: "success" | "warning" | "danger" | "info";
}

export const DASHBOARD_STATS: DashboardStat[] = [
	{ id: "active", label: "Active loans", value: "1,248", change: "+4.2%", positive: true, note: "vs last month", icon: HandCoins, tone: "success" },
	{ id: "pending", label: "Pending approvals", value: "37", change: "+5", positive: false, note: "since yesterday", icon: Clock, tone: "warning" },
	{ id: "overdue", label: "Overdue accounts", value: "14", change: "−3", positive: true, note: "vs last week", icon: CircleAlert, tone: "danger" },
	{ id: "collection", label: "Collection rate", value: "96.8%", change: "+0.6 pts", positive: true, note: "this month", icon: Percent, tone: "info" },
];

export const APPROVAL_STAGES = ["AO", "UM", "AM", "RD"];

export interface LoanApplication {
	id: string;
	client: string;
	cid: string;
	branch: string;
	product: string;
	amount: number;
	termWeeks: number;
	/** Index into APPROVAL_STAGES; APPROVAL_STAGES.length = fully approved. */
	stage: number;
	status: "Pending" | "For Review" | "Approved" | "Rejected" | "Submitted";
	submitted: string;
}

export const LOAN_APPLICATIONS: LoanApplication[] = [
	{ id: "ACC-2026-001", client: "Maria Santos", cid: "CID-2026-0002", branch: "DC 1 Laguna", product: "Sikap 1", amount: 25000, termWeeks: 25, stage: 1, status: "Pending", submitted: "2026-11-03" },
	{ id: "ACC-2026-002", client: "Juan Dela Cruz", cid: "CID-2026-0001", branch: "CARD Indogrosir HO", product: "Microbusiness", amount: 60000, termWeeks: 50, stage: 4, status: "Approved", submitted: "2026-11-02" },
	{ id: "ACC-2026-003", client: "Ana Reyes", cid: "CID-2026-0015", branch: "CI San Rafael, SPC", product: "Housing", amount: 120000, termWeeks: 100, stage: 2, status: "For Review", submitted: "2026-11-02" },
	{ id: "ACC-2026-004", client: "Carlos Reyes", cid: "CID-2026-0003", branch: "CI San Rafael, SPC", product: "Sikap 1", amount: 15000, termWeeks: 25, stage: 0, status: "Submitted", submitted: "2026-11-01" },
	{ id: "ACC-2026-005", client: "Elena Vizcarra", cid: "CID-2026-0004", branch: "DC 1 Laguna", product: "Education", amount: 30000, termWeeks: 50, stage: 1, status: "Rejected", submitted: "2026-10-31" },
	{ id: "ACC-2026-006", client: "Liza Mendoza", cid: "CID-2026-0021", branch: "CARD Indogrosir HO", product: "Microbusiness", amount: 45000, termWeeks: 50, stage: 3, status: "Pending", submitted: "2026-10-31" },
	{ id: "ACC-2026-007", client: "Paolo Cruz", cid: "CID-2026-0027", branch: "DC 1 Laguna", product: "Sikap 1", amount: 20000, termWeeks: 25, stage: 4, status: "Approved", submitted: "2026-10-30" },
	{ id: "ACC-2026-008", client: "Grace Lim", cid: "CID-2026-0033", branch: "CI San Rafael, SPC", product: "Housing", amount: 95000, termWeeks: 100, stage: 2, status: "Pending", submitted: "2026-10-29" },
	{ id: "ACC-2026-009", client: "Ramon Bautista", cid: "CID-2026-0038", branch: "CARD Indogrosir HO", product: "Education", amount: 28000, termWeeks: 50, stage: 1, status: "For Review", submitted: "2026-10-29" },
	{ id: "ACC-2026-010", client: "Teresa Aquino", cid: "CID-2026-0041", branch: "DC 1 Laguna", product: "Microbusiness", amount: 52000, termWeeks: 50, stage: 4, status: "Approved", submitted: "2026-10-28" },
	{ id: "ACC-2026-011", client: "Miguel Navarro", cid: "CID-2026-0046", branch: "CI San Rafael, SPC", product: "Sikap 1", amount: 18000, termWeeks: 25, stage: 0, status: "Submitted", submitted: "2026-10-27" },
	{ id: "ACC-2026-012", client: "Rosa Villanueva", cid: "CID-2026-0052", branch: "CARD Indogrosir HO", product: "Housing", amount: 150000, termWeeks: 100, stage: 2, status: "Rejected", submitted: "2026-10-26" },
	{ id: "ACC-2026-013", client: "Andres Castillo", cid: "CID-2026-0058", branch: "DC 1 Laguna", product: "Sikap 1", amount: 22000, termWeeks: 25, stage: 1, status: "Pending", submitted: "2026-10-25" },
	{ id: "ACC-2026-014", client: "Celia Ramos", cid: "CID-2026-0063", branch: "CI San Rafael, SPC", product: "Education", amount: 35000, termWeeks: 50, stage: 3, status: "For Review", submitted: "2026-10-24" },
];

export interface Escalation {
	date: string;
	status: "done" | "current" | "upcoming";
	day: string;
	action: string;
	recipient: string;
	person?: string;
	notified?: string;
}

export const ESCALATIONS: Escalation[] = [
	{ date: "November 2, 2026", status: "done", day: "Day 0", action: "APE result release / countdown start", recipient: "—" },
	{ date: "November 3, 2026", status: "current", day: "Day 1", action: "First escalation", recipient: "Unit Manager", person: "Juan R. Dela Cruz", notified: "Notification sent to Juan R. Dela Cruz (Unit Manager)" },
	{ date: "November 4, 2026", status: "upcoming", day: "Day 2", action: "Second escalation", recipient: "Area Manager" },
	{ date: "November 6, 2026", status: "upcoming", day: "Day 4", action: "Final escalation / access restriction notice", recipient: "Security Admin" },
];

/** Month-end report readiness per branch, 0–100. */
export const BRANCH_READINESS = [
	{ branch: "DC 1 Laguna", value: 100 },
	{ branch: "CARD Indogrosir HO", value: 75 },
	{ branch: "CI San Rafael, SPC", value: 50 },
	{ branch: "San Pablo Unit", value: 25 },
];

// ── Staff ────────────────────────────────────────────────────────────────────

export interface StaffRecord {
	id: string;
	cid: string;
	name: string;
	institution: string;
	/** Remaining member benefit limit, PHP. */
	mbl: number;
	/** Remaining dental benefit, PHP. */
	dental: number;
	/** National mobile number, digits only (no leading 0). */
	contact: string;
	type: "Staff List" | "Remittance Report";
}

export const INSTITUTIONS = ["CARD Indogrosir HO", "CI San Rafael, SPC", "DC 1 Laguna", "Bakawan Data Analytics"];

export const MOCK_STAFF_RECORDS: StaffRecord[] = [
	{ id: "1", cid: "CID-2026-0001", name: "Juan Dela Cruz", institution: "CARD Indogrosir HO", mbl: 185000, dental: 8500, contact: "9171234567", type: "Staff List" },
	{ id: "2", cid: "CID-2026-0002", name: "Maria Santos", institution: "CARD Indogrosir HO", mbl: 150000, dental: 0, contact: "9187654321", type: "Remittance Report" },
	{ id: "3", cid: "CID-2026-0003", name: "Carlos Reyes", institution: "CI San Rafael, SPC", mbl: 185000, dental: 10000, contact: "9192233445", type: "Staff List" },
	{ id: "4", cid: "CID-2026-0004", name: "Elena Vizcarra", institution: "DC 1 Laguna", mbl: 200000, dental: 15000, contact: "9170001112", type: "Remittance Report" },
	{ id: "5", cid: "CID-2026-0005", name: "Ana Reyes", institution: "DC 1 Laguna", mbl: 175000, dental: 6000, contact: "9175550101", type: "Staff List" },
	{ id: "6", cid: "CID-2026-0006", name: "Ramon Bautista", institution: "Bakawan Data Analytics", mbl: 185000, dental: 12000, contact: "9285550188", type: "Staff List" },
	{ id: "7", cid: "CID-2026-0007", name: "Liza Mendoza", institution: "CARD Indogrosir HO", mbl: 120000, dental: 2500, contact: "9395550142", type: "Remittance Report" },
	{ id: "8", cid: "CID-2026-0008", name: "Paolo Cruz", institution: "CI San Rafael, SPC", mbl: 185000, dental: 9000, contact: "9475550133", type: "Staff List" },
	{ id: "9", cid: "CID-2026-0009", name: "Grace Lim", institution: "DC 1 Laguna", mbl: 160000, dental: 4000, contact: "9565550177", type: "Remittance Report" },
	{ id: "10", cid: "CID-2026-0010", name: "Teresa Aquino", institution: "Bakawan Data Analytics", mbl: 185000, dental: 15000, contact: "9175550199", type: "Staff List" },
	{ id: "11", cid: "CID-2026-0011", name: "Miguel Navarro", institution: "CARD Indogrosir HO", mbl: 95000, dental: 0, contact: "9185550164", type: "Remittance Report" },
	{ id: "12", cid: "CID-2026-0012", name: "Celia Ramos", institution: "CI San Rafael, SPC", mbl: 185000, dental: 7500, contact: "9195550155", type: "Staff List" },
];

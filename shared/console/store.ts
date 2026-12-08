// shared/console/store.ts — the Platform Console's identity and role gating
// (Frontend-Build.md §11.1). The console never shares a session with the Back
// Office: its tokens are in their own cookies and only work on /platform/*.
// Only the admin's profile is kept here, so the UI can gate by role.
"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Me } from "@/shared/auth/session";

export type AdminRole = "super_admin" | "support" | "billing";
export type Admin = { email: string; display_name?: string; role: AdminRole };

/** What each role may do, as capabilities the UI gates with Gate / AccessGuard. */
const CAPS: Record<AdminRole, string[]> = {
	super_admin: ["console.read", "console.provision", "console.support", "console.pair", "console.modules", "console.status", "console.plans", "console.billing", "console.settings", "console.admins"],
	support: ["console.read", "console.provision", "console.support", "console.pair", "console.modules", "console.status", "console.settings"],
	billing: ["console.read", "console.plans", "console.billing", "console.modules", "console.status"],
};

export const useConsole = create<{ admin?: Admin; setAdmin: (a?: Admin) => void }>()(persist((set) => ({ setAdmin: (admin) => set({ admin }) }), { name: "console-admin" }));

/** The console's identity in the shape Gate / AccessGuard expect. */
export function consoleMe(admin: Admin): Me {
	return { user: { id: admin.email, email: admin.email, display_name: admin.display_name }, tenant_id: "platform", membership_id: "", permissions: CAPS[admin.role] ?? ["console.read"], modules: [] };
}

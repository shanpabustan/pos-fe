"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Building2, CreditCard, LayoutDashboard, LifeBuoy, LogOut, Plus, ScrollText, ShieldCheck, Tag, Users, type LucideIcon } from "lucide-react";
import { api, platformAuth } from "@/shared/api/client";
import { SessionOverride, type Guard } from "@/shared/auth/session";
import { consoleMe, useConsole } from "@/shared/console/store";
import { cn } from "@/shared/lib/cn";
import { AppHeader } from "@/shared/ui/AppHeader";
import { Avatar } from "@/shared/ui/Avatar";
import { Button } from "@/shared/ui/Button";
import { ThemeToggle } from "@/shared/ui/ThemeToggle";
import { useAppToast } from "@/shared/ui/ToastContainer";

type Item = Guard & { label: string; href: string; icon: LucideIcon; exact?: boolean };
const NAV: Item[] = [
	{ label: "Dashboard", href: "/console", icon: LayoutDashboard, exact: true },
	{ label: "Tenants", href: "/console/tenants", icon: Building2 },
	{ label: "Provision tenant", href: "/console/tenants/new", icon: Plus, perm: "console.provision" },
	{ label: "Subscriptions", href: "/console/subscriptions", icon: CreditCard },
	{ label: "Plans", href: "/console/plans", icon: Tag, perm: "console.plans" },
	{ label: "Support sessions", href: "/console/support-sessions", icon: LifeBuoy },
	{ label: "Admins", href: "/console/admins", icon: Users, perm: "console.admins" },
	{ label: "Audit", href: "/console/audit", icon: ScrollText },
];

const TITLES: [string, string][] = [["/console/tenants/new", "Provision tenant"], ["/console/tenants", "Tenants"], ["/console/plans", "Plans"], ["/console/subscriptions", "Subscriptions"], ["/console/support-sessions", "Support sessions"], ["/console/admins", "Admins"], ["/console/audit", "Audit"], ["/console", "Dashboard"]];

export function ConsoleShell({ children }: { children: ReactNode }) {
	const pathname = usePathname();
	const router = useRouter();
	const qc = useQueryClient();
	const toast = useAppToast();
	const admin = useConsole((s) => s.admin);
	const setAdmin = useConsole((s) => s.setAdmin);
	const [hydrated, setHydrated] = useState(false);
	// eslint-disable-next-line react-hooks/set-state-in-effect
	useEffect(() => setHydrated(true), []);

	const onLogin = pathname.startsWith("/console/login");
	const me = useMemo(() => (admin ? consoleMe(admin) : null), [admin]);

	// A Back Office tab opened for a support session asks us to end it (platform tokens only work here).
	useEffect(() => {
		const onMessage = async (e: MessageEvent) => {
			const origin = process.env.NEXT_PUBLIC_BACKOFFICE_URL ? new URL(process.env.NEXT_PUBLIC_BACKOFFICE_URL).origin : window.location.origin;
			if (e.origin !== origin || e.data?.type !== "support:end" || !e.data.id) return;
			try {
				await api(`/platform/support-sessions/${e.data.id}/end`, { method: "POST" });
				toast.success("Support session ended.");
			} catch {
				toast.error("Couldn't end the support session. End it from Support sessions.");
			}
		};
		window.addEventListener("message", onMessage);
		return () => window.removeEventListener("message", onMessage);
	}, [toast]);

	// A cookie but no profile (storage cleared): sign in again.
	useEffect(() => {
		if (hydrated && !onLogin && !admin) router.replace(`/console/login?next=${encodeURIComponent(pathname)}`);
	}, [hydrated, onLogin, admin, pathname, router]);

	if (onLogin) return <>{children}</>;
	if (!hydrated || !admin || !me) return <div className="flex min-h-dvh items-center justify-center text-text-500">Loading…</div>;

	const visible = NAV.filter((i) => !i.perm || me.permissions.includes(i.perm as string));
	const title = TITLES.find(([p]) => pathname === p || pathname.startsWith(p + "/"))?.[1] ?? "Platform Console";
	const active = (i: Item) => (i.exact ? pathname === i.href : pathname === i.href || (pathname.startsWith(i.href + "/") && !(i.href === "/console/tenants" && pathname === "/console/tenants/new")));

	async function signOut() {
		await platformAuth("/logout", { method: "POST" }).catch(() => undefined);
		setAdmin(undefined);
		qc.clear();
		router.replace("/console/login");
	}

	return (
		<SessionOverride value={me}>
			<div className="console-theme min-h-dvh bg-canvas lg:grid lg:grid-cols-[15rem_1fr]">
				<aside className="bg-[oklch(20.8%_0.042_265.755)] text-slate-300 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col" aria-label="Console">
					<div className="flex h-16 items-center gap-2.5 border-b border-white/10 px-4">
						<span className="flex size-8 items-center justify-center rounded-lg bg-brand text-white"><ShieldCheck className="size-4" /></span>
						<span className="leading-tight"><span className="block text-sm font-bold text-white">Admin Console</span><span className="block text-[10px] font-semibold uppercase tracking-wider text-indigo-300">Platform-wide</span></span>
					</div>
					<nav className="flex gap-1 overflow-x-auto p-2 lg:flex-1 lg:flex-col lg:overflow-y-auto" aria-label="Main">
						{visible.map((i) => (
							<Link key={i.href} href={i.href} aria-current={active(i) ? "page" : undefined} className={cn("flex h-10 shrink-0 items-center gap-2.5 rounded-lg px-3 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-brand", active(i) ? "bg-brand text-white" : "text-slate-300 hover:bg-white/10 hover:text-white")}>
								<i.icon className="size-4" aria-hidden /> {i.label}
							</Link>
						))}
					</nav>
				</aside>
				<div className="flex min-w-0 flex-col">
					<div className="h-1 bg-brand" aria-hidden />
					<AppHeader className="min-h-16 border-b border-gray-100 bg-surface/80 px-4 py-1 sm:px-6" sticky title={title}
						actions={<>
							<ThemeToggle />
							<div className="flex items-center gap-2">
								<Avatar name={admin.display_name ?? admin.email} size="sm" />
								<div className="hidden text-left leading-tight sm:block"><p className="text-sm font-medium text-text-900">{admin.display_name ?? admin.email}</p><p className="text-xs text-text-500">{admin.role.replace("_", " ")}</p></div>
							</div>
							<Button variant="neutral" size="sm" leftIcon={<LogOut />} onClick={signOut}>Sign out</Button>
						</>} />
					<main id="main" className="flex-1 p-4 sm:p-6">{children}</main>
				</div>
			</div>
		</SessionOverride>
	);
}

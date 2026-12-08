// shared/auth/Landing.tsx — "/" sends each user to their first permitted page
// (a cashier lands on the POS, a stock clerk on stock), computed from the same
// filtered navigation as the sidebar. SKILL.md §1.4.
"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { filterNav, firstHref, NAV_SECTIONS } from "@/shared/layout/navigation";
import { useSession } from "./session";

export function Landing() {
	const router = useRouter();
	const { allowed, isLoading, me } = useSession();
	useEffect(() => {
		if (isLoading || !me) return;
		router.replace(firstHref(filterNav(NAV_SECTIONS, allowed)) ?? "/account");
	}, [isLoading, me, allowed, router]);
	return <div className="flex min-h-dvh items-center justify-center text-sm text-text-500">Opening your workspace…</div>;
}

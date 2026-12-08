// shared/auth/session.tsx — who is signed in, what they may do, which modules
// the tenant has. /auth/me drives the whole UI (Frontend-Build.md §3–4).
"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, type ReactNode } from "react";
import { api, authApi } from "@/shared/api/client";
import { NAV_SECTIONS, filterNav, firstHref } from "@/shared/layout/navigation";
import { useScope } from "./scope";

export type Me = {
	user: { id: string; email: string; full_name?: string; name?: string; display_name?: string; locale?: string };
	tenant_id: string;
	tenant_name?: string;
	membership_id: string;
	location_scope?: string[] | null;
	permissions: string[];
	modules: string[];
	/** Set while a platform admin is acting inside this tenant (Frontend-Build.md §11.4). */
	support_session_id?: string | null;
	support_admin?: string | null;
	support_expires_at?: string | null;
};

/** The Platform Console reuses Gate / AccessGuard with its own identity instead of /auth/me. */
export const SessionOverride = createContext<Me | null>(null);

export type Guard = { perm?: string | string[]; anyPerm?: string[]; module?: string };

export function userDisplayName(me?: Me) {
	const u = me?.user;
	return u?.full_name ?? u?.display_name ?? u?.name ?? u?.email ?? "User";
}

export function useSession() {
	const override = useContext(SessionOverride);
	const q = useQuery({
		queryKey: ["auth", "me"],
		queryFn: async () => (await api<Me>("/auth/me")).data,
		staleTime: 5 * 60_000,
		retry: false,
		enabled: !override,
	});
	const me = override ?? q.data;
	const perms = useMemo(() => new Set(me?.permissions ?? []), [me]);
	const mods = useMemo(() => new Set(["retail_core", ...(me?.modules ?? [])]), [me]);

	const can = useCallback((p: string) => perms.has(p), [perms]);
	const canAny = useCallback((...p: string[]) => p.some((x) => perms.has(x)), [perms]);
	const hasModule = useCallback((m: string) => mods.has(m), [mods]);
	/** Checks a route/nav guard: every `perm`, any of `anyPerm`, and the module. */
	const allowed = useCallback(
		(g: Guard) => {
			if (g.module && !mods.has(g.module)) return false;
			const need = g.perm === undefined ? [] : Array.isArray(g.perm) ? g.perm : [g.perm];
			if (!need.every((p) => perms.has(p))) return false;
			if (g.anyPerm && !g.anyPerm.some((p) => perms.has(p))) return false;
			return true;
		},
		[perms, mods],
	);

	return { me, isLoading: !override && q.isLoading, error: q.error, can, canAny, hasModule, allowed };
}

/** Hides children the user can't use, so a button never leads to a 403. */
export function Gate({ perm, anyPerm, module, children, fallback = null }: Guard & { children: ReactNode; fallback?: ReactNode }) {
	const { allowed, isLoading } = useSession();
	if (isLoading) return null;
	return allowed({ perm, anyPerm, module }) ? <>{children}</> : <>{fallback}</>;
}

/**
 * Page-level guard. There is no "not authorized" screen: a user who opens a
 * page they can't use (an old link, a typed URL) is sent to their first
 * permitted page, or to the neutral account page if they have none.
 * Module-off tenants are handled the same way.
 */
export function AccessGuard({ children, ...guard }: Guard & { children: ReactNode }) {
	const override = useContext(SessionOverride);
	const router = useRouter();
	const pathname = usePathname();
	const { allowed, isLoading, me } = useSession();
	const ok = !!me && allowed(guard);
	const first = override ? "/console" : firstHref(filterNav(NAV_SECTIONS, allowed));
	// Never redirect to the page we are already on.
	const target = first && first !== pathname ? first : override ? undefined : "/account";
	useEffect(() => {
		if (!isLoading && me && !ok && target && target !== pathname) router.replace(target);
	}, [isLoading, me, ok, target, pathname, router]);
	return ok ? <>{children}</> : null;
}

/** Clears every cache and store: data must never leak between tenants. */
export function useResetSession() {
	const qc = useQueryClient();
	const resetScope = useScope((s) => s.reset);
	return useCallback(async () => {
		qc.clear();
		resetScope();
	}, [qc, resetScope]);
}

export async function signOut() {
	await authApi("/logout", { method: "POST" }).catch(() => undefined);
}

"use client";

import { useQueryClient } from "@tanstack/react-query";
import { UserRoundX } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { filterNav, firstHref, NAV_SECTIONS } from "@/shared/layout/navigation";
import { signOut, useSession, userDisplayName } from "@/shared/auth/session";
import { Button } from "@/shared/ui/Button";

/**
 * The one place a "no access" message appears: an account with no permitted
 * pages at all. Everyone else just doesn't see what they can't use.
 */
export function NoModules() {
	const router = useRouter();
	const qc = useQueryClient();
	const { me, allowed, isLoading } = useSession();
	const home = firstHref(filterNav(NAV_SECTIONS, allowed));
	// Access may have been granted since: go there.
	useEffect(() => {
		if (!isLoading && me && home) router.replace(home);
	}, [isLoading, me, home, router]);
	if (isLoading || home) return null;
	return (
		<div className="mx-auto flex max-w-md flex-col items-center gap-4 py-16 text-center">
			<span className="flex size-14 items-center justify-center rounded-2xl bg-brand-subtle text-brand-fg"><UserRoundX size={26} aria-hidden /></span>
			<h2 className="text-xl font-semibold text-text-900">Your account has no modules assigned</h2>
			<p className="text-sm text-text-500">Signed in as {userDisplayName(me)}. Contact your administrator to be given a role, then refresh this page.</p>
			<div className="flex gap-2">
				<Button variant="secondary" onClick={() => qc.invalidateQueries({ queryKey: ["auth", "me"] })}>Refresh access</Button>
				<Button variant="neutral" onClick={async () => { await signOut(); qc.clear(); router.replace("/login"); }}>Sign out</Button>
			</div>
		</div>
	);
}

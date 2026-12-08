// shared/layout/SupportBanner.tsx — shown in the Back Office while a platform
// admin is acting inside the tenant (Frontend-Build.md §11.4):
// "Support session: <admin> · ends in 42 min · End session".
"use client";

import { LifeBuoy } from "lucide-react";
import { useEffect, useState } from "react";
import type { Me } from "@/shared/auth/session";
import { Button } from "@/shared/ui/Button";

export function SupportBanner({ me, onEnd }: { me: Me; onEnd: () => void }) {
	const [left, setLeft] = useState<number>();
	const [admin, setAdmin] = useState<string>();
	useEffect(() => {
		// /auth/me carries only support_session_id, so who and when come from the hand-off.
		let info: { admin?: string; expires_at?: string } = {};
		try {
			info = JSON.parse(sessionStorage.getItem("support-session") ?? "{}");
		} catch {
			/* no stored info */
		}
		const expires = me.support_expires_at ?? info.expires_at;
		// eslint-disable-next-line react-hooks/set-state-in-effect
		setAdmin(me.support_admin ?? info.admin ?? undefined);
		if (!expires) return;
		const tick = () => setLeft(Math.max(0, Math.ceil((new Date(expires).getTime() - Date.now()) / 60000)));
		tick();
		const t = setInterval(tick, 15_000);
		return () => clearInterval(t);
	}, [me.support_expires_at, me.support_admin]);
	return (
		<div role="status" className="fixed inset-x-0 top-0 z-[60] flex flex-wrap items-center gap-x-3 gap-y-1 bg-amber-500 px-4 py-2 text-sm font-medium text-amber-950">
			<LifeBuoy className="size-4" aria-hidden />
			<span>
				Support session{admin ? `: ${admin}` : ""}
				{left !== undefined && ` · ends in ${left} min`}
			</span>
			<Button size="xs" variant="neutral" className="ml-auto" onClick={onEnd}>
				End session
			</Button>
		</div>
	);
}

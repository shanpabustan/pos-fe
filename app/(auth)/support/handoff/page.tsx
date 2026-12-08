"use client";

// app/(auth)/support/handoff/page.tsx — one-time hand-off for a support session.
// The console opens this page in a new tab and sends the tenant token with
// postMessage, so it never appears in a URL, history or log. We hand it to the
// server (httpOnly cookie) and go to the dashboard.
import { LifeBuoy } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { authApi, describeError } from "@/shared/api/client";
import { Callout } from "@/shared/ui/Callout";

const CONSOLE_ORIGIN = process.env.NEXT_PUBLIC_CONSOLE_ORIGIN || "";

export default function HandoffPage() {
	const router = useRouter();
	const [error, setError] = useState<string>();

	useEffect(() => {
		if (!window.opener) {
			// eslint-disable-next-line react-hooks/set-state-in-effect
			setError("Open this page from the Platform Console (Open support session).");
			return;
		}
		const allowed = CONSOLE_ORIGIN || location.origin;
		const onMessage = async (e: MessageEvent) => {
			// Only the window that opened us, and only from the console's origin.
			if (e.source !== window.opener || e.origin !== allowed || e.data?.type !== "support:token") return;
			window.removeEventListener("message", onMessage);
			try {
				await authApi("/support-handoff", { method: "POST", body: { access_token: e.data.access_token, minutes: e.data.minutes } });
				// /auth/me only carries the session id, so remember who and until when for the banner.
				sessionStorage.setItem("support-session", JSON.stringify({ admin: e.data.admin, expires_at: e.data.expires_at ?? new Date(Date.now() + (e.data.minutes ?? 60) * 60000).toISOString() }));
				router.replace("/dashboard");
			} catch (err) {
				setError(describeError(err));
			}
		};
		window.addEventListener("message", onMessage);
		window.opener.postMessage({ type: "support:ready" }, allowed);
		return () => window.removeEventListener("message", onMessage);
	}, [router]);

	return (
		<main className="flex min-h-dvh items-center justify-center bg-canvas p-4">
			<div className="w-full max-w-sm space-y-4 rounded-2xl border border-text-200 bg-surface p-6 text-center">
				<span className="mx-auto flex size-12 items-center justify-center rounded-xl bg-brand-subtle text-brand-fg"><LifeBuoy size={22} /></span>
				<h1 className="text-lg font-semibold text-text-900">Starting support session…</h1>
				{error ? <Callout tone="danger">{error}</Callout> : <p className="text-sm text-text-500">One moment.</p>}
			</div>
		</main>
	);
}

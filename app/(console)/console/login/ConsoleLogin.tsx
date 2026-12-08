"use client";

import { ShieldCheck } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { describeError, isApiError, platformAuth } from "@/shared/api/client";
import { useConsole, type Admin } from "@/shared/console/store";
import { Button } from "@/shared/ui/Button";
import { Callout } from "@/shared/ui/Callout";
import { Field } from "@/shared/ui/Field";
import { Input } from "@/shared/ui/Input";

export function ConsoleLogin() {
	const router = useRouter();
	const params = useSearchParams();
	const setAdmin = useConsole((s) => s.setAdmin);
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [error, setError] = useState<string>();
	const [busy, setBusy] = useState(false);
	const next = params.get("next");
	const dest = next && next.startsWith("/console") && !next.startsWith("//") ? next : "/console";

	async function submit(e: FormEvent) {
		e.preventDefault();
		if (!email.trim() || !password) return setError("Enter your email and password.");
		setBusy(true);
		setError(undefined);
		try {
			const r = await platformAuth<{ admin?: Partial<Admin> & { role?: Admin["role"] } }>("/login", { method: "POST", body: { email: email.trim(), password } });
			const a = r.data.admin;
			setAdmin({ email: a?.email ?? email.trim(), display_name: a?.display_name, role: a?.role ?? "support" });
			router.replace(dest);
		} catch (err) {
			setError(isApiError(err) && err.status === 401 ? "Email or password is incorrect." : describeError(err));
		} finally {
			setBusy(false);
		}
	}

	return (
		<main className="flex min-h-dvh items-center justify-center bg-canvas p-4">
			<form noValidate onSubmit={submit} className="w-full max-w-md space-y-4 rounded-2xl border border-text-200 bg-surface p-6 shadow-sm sm:p-8">
				<div className="flex items-center gap-3">
					<span className="flex size-11 items-center justify-center rounded-xl bg-brand text-white"><ShieldCheck size={22} /></span>
					<div>
						<h1 className="text-xl font-semibold text-text-900">Platform Console</h1>
						<p className="text-sm text-text-500">For the platform operator team only</p>
					</div>
				</div>
				{error && <Callout tone="danger">{error}</Callout>}
				<Field label="Email" required><Input type="email" autoFocus autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
				<Field label="Password" required><Input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
				<Button type="submit" className="w-full" size="lg" loading={busy}>Sign in</Button>
			</form>
		</main>
	);
}

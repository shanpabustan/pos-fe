"use client";

import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { LogIn } from "lucide-react";
import { authApi, describeError, isApiError } from "@/shared/api/client";
import { type Membership, TenantPicker } from "@/shared/auth/TenantPicker";
import { useScope } from "@/shared/auth/scope";
import { Button } from "@/shared/ui/Button";
import { Callout } from "@/shared/ui/Callout";
import { Field } from "@/shared/ui/Field";
import { Input } from "@/shared/ui/Input";
import { useAppToast } from "@/shared/ui/ToastContainer";

type LoginResponse = { user: { email: string }; memberships: Membership[]; has_session: boolean };

export function LoginForm() {
	const router = useRouter();
	const params = useSearchParams();
	const qc = useQueryClient();
	const resetScope = useScope((s) => s.reset);
	const toast = useAppToast();

	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [tenantSlug, setTenantSlug] = useState("");
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string>();
	const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
	const [memberships, setMemberships] = useState<Membership[]>();
	const [picking, setPicking] = useState<string>();

	const next = params.get("next");
	// Only same-site paths: never follow an absolute URL from the query string.
	const destination = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";

	function enter() {
		// A new session: nothing from a previous user or tenant may survive.
		qc.clear();
		resetScope();
		router.replace(destination);
	}

	async function submit(e: FormEvent) {
		e.preventDefault();
		setError(undefined);
		const errs: Record<string, string> = {};
		if (!email.trim()) errs.email = "Enter your email.";
		if (!password) errs.password = "Enter your password.";
		setFieldErrors(errs);
		if (Object.keys(errs).length) return;

		setBusy(true);
		try {
			const { data } = await authApi<LoginResponse>("/login", {
				method: "POST",
				body: { email: email.trim(), password, ...(tenantSlug.trim() && { tenant_slug: tenantSlug.trim() }) },
			});
			if (data.has_session) return enter();
			if (data.memberships?.length) setMemberships(data.memberships);
			else setError("Your account isn't linked to any organisation yet. Contact your administrator.");
		} catch (err) {
			if (isApiError(err) && err.fields.length) setFieldErrors(err.fieldMap());
			setError(isApiError(err) && err.status === 401 ? "Email or password is incorrect." : describeError(err));
		} finally {
			setBusy(false);
		}
	}

	async function pick(tenantId: string) {
		setPicking(tenantId);
		try {
			await authApi("/switch-tenant", { method: "POST", body: { tenant_id: tenantId } });
			enter();
		} catch (err) {
			toast.error(describeError(err));
			setPicking(undefined);
		}
	}

	return (
		<main className="flex min-h-dvh items-center justify-center bg-canvas p-4">
			<div className="w-full max-w-md space-y-6 rounded-2xl border border-text-200 bg-surface p-6 shadow-sm sm:p-8">
				<div className="flex items-center gap-3">
					<span className="relative size-10">
						<Image src="/Bakawan_Logo.png" alt="" fill sizes="40px" className="object-contain" priority />
					</span>
					<div>
						<h1 className="text-xl font-semibold text-text-900">{memberships ? "Choose an organisation" : "Sign in"}</h1>
						<p className="text-sm text-text-500">POS / MMS Back Office</p>
					</div>
				</div>

				{memberships ? (
					<TenantPicker memberships={memberships} onPick={pick} busyId={picking} />
				) : (
					<form noValidate onSubmit={submit} className="flex flex-col gap-4">
						{error && <Callout tone="danger">{error}</Callout>}
						<Field label="Email" required error={fieldErrors.email}>
							<Input type="email" autoComplete="username" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
						</Field>
						<Field label="Password" required error={fieldErrors.password}>
							<Input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
						</Field>
						<Field label="Organisation" helper="Optional. Skip the picker by entering your organisation's short name." error={fieldErrors.tenant_slug}>
							<Input value={tenantSlug} onChange={(e) => setTenantSlug(e.target.value)} placeholder="e.g. demo" autoComplete="organization" />
						</Field>
						<Button type="submit" loading={busy} leftIcon={<LogIn />} className="mt-1">
							Sign in
						</Button>
					</form>
				)}
			</div>
		</main>
	);
}

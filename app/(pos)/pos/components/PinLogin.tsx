"use client";

import { useQueryClient } from "@tanstack/react-query";
import { CloudOff, Lock } from "lucide-react";
import { useState, type FormEvent } from "react";
import { api, describeError, deviceAuth, isApiError } from "@/shared/api/client";
import type { Me } from "@/shared/auth/session";
import { useConn } from "@/shared/pos/connectivity";
import { verifyOffline } from "@/shared/pos/roster";
import { usePos, type Device } from "@/shared/pos/store";
import { Button } from "@/shared/ui/Button";
import { Callout } from "@/shared/ui/Callout";
import { Field } from "@/shared/ui/Field";
import { Input } from "@/shared/ui/Input";
import { NumericKeypad } from "@/shared/ui/pos";
import { Tabs } from "@/shared/ui/Tabs";

/**
 * Cashier sign-in on a paired till (POST /devices/login): employee code + PIN
 * is the quick path, email + password the fallback. With no connection the PIN
 * is checked against the encrypted local roster.
 */
export function PinLogin({ device, reason }: { device: Device; reason?: string }) {
	const qc = useQueryClient();
	const online = useConn((s) => s.online);
	const setCashier = usePos((s) => s.setCashier);
	const setDevice = usePos((s) => s.setDevice);
	const [mode, setMode] = useState("pin");
	const [code, setCode] = useState("");
	const [pin, setPin] = useState("");
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [error, setError] = useState<string>();
	const [busy, setBusy] = useState(false);

	async function submit(e?: FormEvent) {
		e?.preventDefault();
		setError(undefined);
		if (mode === "pin" ? !code.trim() || pin.length < 4 : !email.trim() || !password) return setError(mode === "pin" ? "Enter your employee code and PIN." : "Enter your email and password.");
		setBusy(true);
		try {
			if (online) {
				try {
					await deviceAuth("/login", { method: "POST", body: mode === "pin" ? { employee_code: code.trim(), pin } : { email: email.trim(), password } });
					qc.clear();
					const me = (await api<Me>("/auth/me", { noRedirect: true })).data;
					return setCashier({ membershipId: me.membership_id, name: me.user.display_name ?? me.user.full_name ?? me.user.email, employeeCode: code.trim() || undefined, permissions: me.permissions, offline: false });
				} catch (err) {
					// A real answer from the server (wrong PIN, lockout, not assigned here) is final.
					if (!(isApiError(err) && (err.status === 0 || err.status >= 500))) throw err;
				}
			}
			// Offline (or the server is unreachable): check the PIN on this till.
			if (mode !== "pin") return setError("Password sign-in needs a connection. Use your PIN, or reconnect.");
			const r = await verifyOffline(code, pin);
			if (!r.ok) return setError(r.message);
			setCashier({ membershipId: r.member.membership_id, name: r.member.display_name, employeeCode: r.member.employee_code, permissions: r.member.permissions, offline: true });
		} catch (err) {
			if (isApiError(err) && err.code === "DEVICE_NOT_PAIRED") return setDevice(undefined); // back to the pairing screen
			if (isApiError(err) && err.status === 403) setError("You aren't assigned to this store. Ask a manager.");
			else if (isApiError(err) && err.status === 429) setError("Too many tries. Wait a moment, or use your password.");
			else setError(describeError(err));
			if (isApiError(err) && err.status === 401) setPin("");
		} finally {
			setBusy(false);
		}
	}

	return (
		<main className="flex min-h-dvh items-center justify-center bg-canvas p-4">
			<form noValidate onSubmit={submit} className="w-full max-w-md space-y-4 rounded-2xl border border-text-200 bg-surface p-6 shadow-sm sm:p-8">
				<div className="flex items-center gap-3">
					<span className="flex size-12 items-center justify-center rounded-xl bg-brand-subtle text-brand-fg">
						<Lock size={22} />
					</span>
					<div>
						<h1 className="text-xl font-semibold text-text-900">Sign in</h1>
						<p className="text-sm text-text-500">
							{device.locationName} · {device.terminalName}
						</p>
					</div>
				</div>
				{reason && <Callout tone="info">{reason}</Callout>}
				{!online && (
					<Callout tone="warning">
						<span className="flex items-center gap-1.5">
							<CloudOff className="size-4" /> Offline. PIN sign-in works from this till&apos;s saved staff list.
						</span>
					</Callout>
				)}
				{error && <Callout tone="danger">{error}</Callout>}
				<Tabs variant="track" size="sm" aria-label="Sign-in method" value={mode} onValueChange={(v) => { setMode(v); setError(undefined); }} items={[{ value: "pin", label: "PIN" }, { value: "password", label: "Email & password" }]} />
				{mode === "pin" ? (
					<>
						<Field label="Employee code">
							<Input autoFocus className="h-14 text-xl" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" />
						</Field>
						<div className="text-center text-4xl tracking-[0.5em] tabular-nums" role="status" aria-label={`${pin.length} digits entered`}>
							{pin ? "•".repeat(pin.length) : <span className="text-text-300">••••</span>}
						</div>
						<NumericKeypad value={pin} onChange={setPin} maxLength={8} onSubmit={() => void submit()} submitLabel={busy ? "Signing in…" : "Sign in"} />
					</>
				) : (
					<>
						<Field label="Email">
							<Input type="email" className="h-12" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" />
						</Field>
						<Field label="Password">
							<Input type="password" className="h-12" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
						</Field>
						<Button type="submit" size="xl" className="w-full" loading={busy}>
							Sign in
						</Button>
					</>
				)}
			</form>
		</main>
	);
}

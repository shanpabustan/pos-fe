// shared/pos/override.tsx — supervisor override (Frontend-Build.md §6.6).
// When a cashier hits a permission-gated action, a supervisor signs in on the
// same device with employee code + PIN (POST /devices/login). Their token is
// kept in memory for that one action and then dropped. Offline, the PIN is
// checked against the local roster instead and the action is recorded with the
// supervisor's membership id.
"use client";

import { ShieldCheck } from "lucide-react";
import { useState } from "react";
import { create } from "zustand";
import { api, describeError, deviceAuth, isApiError } from "@/shared/api/client";
import { useConn } from "@/shared/pos/connectivity";
import { verifyOfflineSupervisor } from "@/shared/pos/roster";
import { Callout } from "@/shared/ui/Callout";
import { Dialog } from "@/shared/ui/Dialog";
import { Field } from "@/shared/ui/Field";
import { Input } from "@/shared/ui/Input";
import { NumericKeypad } from "@/shared/ui/pos";
import { Button } from "@/shared/ui/Button";

export type Override = { membershipId: string; name: string; /** Absent when approved offline. */ token?: string };

type Pending = { permission: string; reason: string; resolve: (o: Override | null) => void };
const usePending = create<{ pending?: Pending; set: (p?: Pending) => void }>((set) => ({ set: (pending) => set({ pending }) }));

/** Ask for a supervisor. Resolves with who approved, or null if the dialog was cancelled. */
export function requestOverride(permission: string, reason: string): Promise<Override | null> {
	return new Promise((resolve) => usePending.getState().set({ permission, reason, resolve }));
}

export function OverrideHost() {
	const pending = usePending((s) => s.pending);
	const online = useConn((s) => s.online);
	const [code, setCode] = useState("");
	const [pin, setPin] = useState("");
	const [error, setError] = useState<string>();
	const [busy, setBusy] = useState(false);
	if (!pending) return null;

	const done = (o: Override | null) => {
		pending.resolve(o);
		usePending.getState().set(undefined);
		setCode("");
		setPin("");
		setError(undefined);
	};

	async function submit() {
		if (!pending) return;
		if (!code.trim() || pin.length < 4) return setError("Enter the supervisor's employee code and PIN.");
		setBusy(true);
		setError(undefined);
		try {
			if (online) {
				try {
					const r = await deviceAuth<{ token?: string; membership_id?: string; user?: { display_name?: string; full_name?: string; email?: string } }>("/login", { method: "POST", query: { mode: "override" }, body: { employee_code: code.trim(), pin } });
					const token = r.data.token;
					if (!token) throw new Error("Sign-in did not return a token.");
					// The supervisor must hold the permission being asked for.
					const me = await api<{ permissions: string[]; membership_id: string; user: { display_name?: string; full_name?: string; email?: string } }>("/auth/me", { overrideToken: token, noRedirect: true });
					if (!me.data.permissions.includes(pending.permission)) return setError("This person can't approve that action.");
					const u = me.data.user ?? r.data.user ?? {};
					return done({ membershipId: me.data.membership_id ?? r.data.membership_id ?? "", name: u.display_name ?? u.full_name ?? u.email ?? "Supervisor", token });
				} catch (e) {
					if (!(isApiError(e) && (e.status === 0 || e.status >= 500))) throw e;
					// Network trouble: fall through to the local roster.
				}
			}
			const off = await verifyOfflineSupervisor(code, pin, pending.permission);
			if (!off.ok) return setError(off.message);
			done({ membershipId: off.member.membership_id, name: off.member.display_name });
		} catch (e) {
			setError(isApiError(e) && e.status === 401 ? "Employee code or PIN is incorrect." : describeError(e));
		} finally {
			setBusy(false);
		}
	}

	return (
		<Dialog open size="sm" onClose={busy ? undefined : () => done(null)} title="Supervisor approval" description={pending.reason}>
			<div className="space-y-4">
				{!online && <Callout tone="warning">Offline: the PIN is checked on this till.</Callout>}
				{error && <Callout tone="danger">{error}</Callout>}
				<Field label="Supervisor employee code">
					<Input autoFocus className="h-12 text-lg" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" leftIcon={<ShieldCheck />} />
				</Field>
				<div className="text-center text-3xl tracking-[0.5em] tabular-nums" aria-label={`${pin.length} digits entered`}>
					{pin ? "•".repeat(pin.length) : <span className="text-text-300">••••</span>}
				</div>
				<NumericKeypad value={pin} onChange={setPin} maxLength={8} onSubmit={submit} submitLabel={busy ? "Checking…" : "Approve"} />
				<Button variant="neutral" className="w-full" onClick={() => done(null)} disabled={busy}>
					Cancel
				</Button>
			</div>
		</Dialog>
	);
}

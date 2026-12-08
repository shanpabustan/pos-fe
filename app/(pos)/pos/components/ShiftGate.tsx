"use client";

import { useEffect, useState } from "react";
import { api, describeError, isApiError } from "@/shared/api/client";
import { useSession, userDisplayName } from "@/shared/auth/session";
import { toMoney } from "@/shared/lib/money";
import { uuidv7 } from "@/shared/lib/uuid";
import { usePos, type Device } from "@/shared/pos/store";
import { FormField } from "@/shared/screens/form";
import type { Row } from "@/shared/screens/types";
import { Button } from "@/shared/ui/Button";
import { Callout } from "@/shared/ui/Callout";

/** Selling is blocked until a cash session is open on this terminal. */
export function ShiftGate({ device }: { device: Device }) {
	const { me, can } = useSession();
	const setShift = usePos((s) => s.setShift);
	const setCashier = usePos((s) => s.setCashier);
	const [checking, setChecking] = useState(true);
	const [float, setFloat] = useState("0.00");
	const [error, setError] = useState<string>();
	const [busy, setBusy] = useState(false);
	const [key] = useState(uuidv7);

	useEffect(() => {
		let live = true;
		api<Row[]>("/sales/cash-sessions", { query: { status: "open", terminal_id: device.terminalId, limit: 5 }, noRedirect: true })
			.then((r) => {
				const s = (Array.isArray(r.data) ? r.data : (r.data as Row)?.items ?? [])[0];
				if (live && s) setShift({ cashSessionId: String(s.id), openedAt: String(s.opened_at ?? ""), openingFloat: String(s.opening_float ?? "0") });
			})
			.catch((e) => live && isApiError(e) && e.status === 0 && setError("Can't reach the server, so we can't check for an open shift. Check the connection."))
			.finally(() => live && setChecking(false));
		return () => { live = false; };
	}, [device.terminalId, setShift]);

	async function open() {
		if (!/^\d*\.?\d+$/.test(float)) return setError("Enter the opening float, e.g. 2000.00.");
		setBusy(true);
		setError(undefined);
		try {
			const r = await api<Row>("/sales/cash-sessions", { method: "POST", body: { terminal_id: device.terminalId, opening_float: toMoney(float) }, idempotencyKey: key, noRedirect: true });
			setShift({ cashSessionId: String(r.data.id), openedAt: String(r.data.opened_at ?? new Date().toISOString()), openingFloat: toMoney(float) });
		} catch (e) {
			setError(describeError(e));
		} finally {
			setBusy(false);
		}
	}

	return (
		<main className="flex min-h-dvh items-center justify-center bg-canvas p-4">
			<div className="w-full max-w-md space-y-5 rounded-2xl border border-text-200 bg-surface p-6 sm:p-8">
				<div>
					<p className="text-sm text-text-500">{device.locationName} · {device.terminalName}</p>
					<h1 className="text-xl font-semibold text-text-900">Hello, {userDisplayName(me).split(" ")[0]}</h1>
				</div>
				{checking ? <p className="py-6 text-center text-sm text-text-500">Checking for an open shift…</p> : (
					<>
						{error && <Callout tone="danger">{error}</Callout>}
						{can("cash.open_close") ? (
							<>
								<FormField def={{ name: "float", label: "Opening float (cash in the drawer)", type: "money", required: true }} value={float} onChange={(v) => setFloat(String(v))} />
								<Button size="xl" className="w-full" onClick={open} loading={busy}>Open shift</Button>
							</>
						) : <Callout tone="warning">Your role can&apos;t open a shift. Ask a supervisor to open one for this terminal.</Callout>}
					</>
				)}
				<button type="button" className="text-sm text-text-500 underline" onClick={() => setCashier(undefined)}>Not you? Sign out</button>
			</div>
		</main>
	);
}

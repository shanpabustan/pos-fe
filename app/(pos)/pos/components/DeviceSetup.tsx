"use client";

import Link from "next/link";
import { KeyRound, MonitorSmartphone } from "lucide-react";
import { useState, type FormEvent } from "react";
import { describeError, deviceAuth } from "@/shared/api/client";
import { usePos } from "@/shared/pos/store";
import { Button } from "@/shared/ui/Button";
import { Callout } from "@/shared/ui/Callout";
import { Field } from "@/shared/ui/Field";
import { Input } from "@/shared/ui/Input";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Ctx = Record<string, any>;

/** A stable id for this browser/install, sent with the pairing request. */
function fingerprint() {
	const k = "pos-fingerprint";
	let v = localStorage.getItem(k);
	if (!v) localStorage.setItem(k, (v = crypto.randomUUID()));
	return v;
}

/** "abcd2345" → "ABCD-2345". */
const formatCode = (raw: string) => {
	const c = raw.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
	return c.length > 4 ? `${c.slice(0, 4)}-${c.slice(4)}` : c;
};

/**
 * First launch: enter the pairing code a manager made in Back Office → Terminals
 * (or a platform admin in the console). The device key is stored by the server
 * in an httpOnly cookie; the page only sees the boot context.
 */
export function DeviceSetup() {
	const setDevice = usePos((s) => s.setDevice);
	const [code, setCode] = useState("");
	const [name, setName] = useState(() => `POS ${typeof navigator !== "undefined" ? navigator.platform : ""}`.trim());
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string>();

	async function pair(e: FormEvent) {
		e.preventDefault();
		if (code.length < 9) return setError("Enter the 8-character code, e.g. ABCD-2345.");
		setBusy(true);
		setError(undefined);
		try {
			const r = await deviceAuth<{ context?: Ctx } & Ctx>("/pair", { method: "POST", body: { code, device_name: name.trim() || "POS", app_version: "web-1.0.0", fingerprint: fingerprint() } });
			const c: Ctx = r.data.context ?? r.data;
			// The API's context is flat: terminal_id, terminal_name, location_id, location_name, ...
			setDevice({
				terminalId: String(c.terminal_id ?? c.terminal?.id),
				terminalName: String(c.terminal_name ?? c.terminal_code ?? c.terminal?.name ?? "Terminal"),
				locationId: String(c.location_id ?? c.location?.id),
				locationName: String(c.location_name ?? c.location?.name ?? "Store"),
				timezone: c.timezone ?? c.location?.timezone,
				currency: c.currency_code ?? c.base_currency ?? c.currency,
				modules: c.modules,
				tenantName: c.tenant_name ?? c.tenant?.name,
			});
		} catch (err) {
			setError(describeError(err));
		} finally {
			setBusy(false);
		}
	}

	return (
		<main className="flex min-h-dvh items-center justify-center bg-canvas p-4">
			<form noValidate onSubmit={pair} className="w-full max-w-md space-y-5 rounded-2xl border border-text-200 bg-surface p-6 shadow-sm sm:p-8">
				<div className="flex items-center gap-3">
					<span className="flex size-12 items-center justify-center rounded-xl bg-brand-subtle text-brand-fg">
						<MonitorSmartphone size={24} />
					</span>
					<div>
						<h1 className="text-xl font-semibold text-text-900">Pair this till</h1>
						<p className="text-sm text-text-500">Enter the code from Back Office → Terminals → Pair device.</p>
					</div>
				</div>
				{error && <Callout tone="danger">{error}</Callout>}
				<Field label="Pairing code" required helper="The code works once and expires after 15 minutes.">
					<Input autoFocus className="h-16 text-center text-3xl font-semibold uppercase tracking-[0.3em]" value={code} onChange={(e) => setCode(formatCode(e.target.value))} placeholder="ABCD-2345" autoComplete="off" spellCheck={false} leftIcon={<KeyRound />} />
				</Field>
				<Field label="Device name" helper="Shown in Back Office, so you can tell tills apart.">
					<Input className="h-12" value={name} onChange={(e) => setName(e.target.value)} />
				</Field>
				<Button type="submit" size="xl" className="w-full" loading={busy}>
					Pair
				</Button>
				<Link href="/dashboard" className="block text-center text-sm text-text-500 hover:underline">
					Back to Back Office
				</Link>
			</form>
		</main>
	);
}

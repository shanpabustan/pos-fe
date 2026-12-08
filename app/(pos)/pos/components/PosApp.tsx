"use client";

import { useEffect, useMemo, useState } from "react";
import { api, configureApi, isApiError, setApiTerminalId } from "@/shared/api/client";
import { AccessGuard, SessionOverride, useSession, type Me } from "@/shared/auth/session";
import { getMeta } from "@/shared/offline/store";
import { useConn, useSyncEngine } from "@/shared/pos/connectivity";
import { OverrideHost } from "@/shared/pos/override";
import { ReceiptPrint } from "@/shared/pos/printing";
import { usePos } from "@/shared/pos/store";
import { DeviceSetup } from "./DeviceSetup";
import { InitialSync } from "./InitialSync";
import { PinLogin } from "./PinLogin";
import { SellScreen } from "./SellScreen";
import { ShiftGate } from "./ShiftGate";

/**
 * POS root. Phases: pair → cashier sign-in → first sync → open shift → sell.
 * The till signs in with its paired device (not the Back Office login), so
 * automatic login redirects are turned off here.
 */
export function PosApp() {
	const device = usePos((s) => s.device);
	const cashier = usePos((s) => s.cashier);
	const shift = usePos((s) => s.shift);
	const setDevice = usePos((s) => s.setDevice);
	const setCashier = usePos((s) => s.setCashier);
	const online = useConn((s) => s.online);
	const [hydrated, setHydrated] = useState(false);
	const [synced, setSynced] = useState<boolean>();

	useEffect(() => {
		// eslint-disable-next-line react-hooks/set-state-in-effect
		setHydrated(true);
		configureApi({ redirectOnAuth: false });
		return () => configureApi({ redirectOnAuth: true });
	}, []);

	useEffect(() => {
		setApiTerminalId(device?.terminalId);
		return () => setApiTerminalId(undefined);
	}, [device?.terminalId]);
	useSyncEngine(device?.terminalId);

	// Boot: GET /devices/me records a heartbeat. A 401 means the device was unpaired:
	// drop the pairing (the outbox is kept and syncs when the till is paired again).
	useEffect(() => {
		if (!device || !online) return;
		api("/devices/me", { noRedirect: true }).catch((e) => {
			if (isApiError(e) && e.status === 401) setDevice(undefined);
		});
	}, [device, online, setDevice]);

	useEffect(() => {
		if (!device) return;
		void getMeta<string>("lastCatalogSync").then((v) => setSynced(!!v));
	}, [device]);

	// Offline cashiers have no token: give the app their roster permissions instead of /auth/me.
	const offlineMe = useMemo<Me | null>(
		() => (cashier?.offline ? { user: { id: cashier.membershipId, email: "", display_name: cashier.name }, tenant_id: "", membership_id: cashier.membershipId, permissions: cashier.permissions, modules: device?.modules ?? [] } : null),
		[cashier, device?.modules],
	);

	if (!hydrated) return <div className="flex min-h-dvh items-center justify-center text-text-500">Starting POS…</div>;

	let screen;
	if (!device) screen = <DeviceSetup />;
	else if (!cashier) screen = <PinLogin device={device} />;
	else if (cashier.offline && online) screen = <PinLogin device={device} reason="You're back online. Sign in again to reconnect. Your basket is kept." />;
	else if (synced === undefined) screen = <div className="flex min-h-dvh items-center justify-center text-text-500">Loading…</div>;
	else if (!synced) screen = <InitialSync device={device} onDone={() => setSynced(true)} />;
	else
		screen = (
			<SessionOverride value={offlineMe}>
				<SignedIn onExpired={() => setCashier(undefined)}>{!shift ? <ShiftGate device={device} /> : <SellScreen device={device} shift={shift} />}</SignedIn>
			</SessionOverride>
		);

	return (
		<>
			{screen}
			<OverrideHost />
			<ReceiptPrint />
		</>
	);
}

/** Checks the cashier's session; an expired token sends them back to the PIN screen. */
function SignedIn({ children, onExpired }: { children: React.ReactNode; onExpired: () => void }) {
	const { error, isLoading } = useSession();
	const expired = isApiError(error) && error.status === 401;
	useEffect(() => {
		if (expired) onExpired();
	}, [expired, onExpired]);
	if (isLoading) return <div className="flex min-h-dvh items-center justify-center text-text-500">Loading…</div>;
	return <AccessGuard perm="sales.sell">{children}</AccessGuard>;
}

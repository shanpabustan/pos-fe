// shared/pos/connectivity.ts — online/offline state and the sync loop.
// A heartbeat every 15 s, plus the browser's online/offline events and any
// failed request, decide "online". While online the outbox is drained with
// backoff. `pos.offline_max_hours` caps how long the till may sell offline.
"use client";

import { useEffect } from "react";
import { create } from "zustand";
import { api } from "@/shared/api/client";
import { getMeta, setMeta } from "@/shared/offline/store";
import { pullRoster, rosterAge } from "./roster";
import { backoffMs, drainOutbox, outboxItems } from "./sync";

type Conn = {
	online: boolean;
	syncing: boolean;
	queued: number;
	oldestMs: number;
	offlineSince?: number;
	maxHours: number;
	lastError?: string;
	setOnline: (o: boolean) => void;
};

export const useConn = create<Conn>((set, get) => ({
	online: true,
	syncing: false,
	queued: 0,
	oldestMs: 0,
	maxHours: 24,
	setOnline: (online) => {
		const s = get();
		if (online === s.online) return;
		set({ online, offlineSince: online ? undefined : Date.now() });
		void setMeta("offlineSince", online ? null : Date.now());
	},
}));

/** Fraction of the offline allowance used (0..1+). */
export function offlineUsage(c: Pick<Conn, "online" | "offlineSince" | "maxHours">) {
	if (c.online || !c.offlineSince || !c.maxHours) return 0;
	return (Date.now() - c.offlineSince) / (c.maxHours * 3_600_000);
}

async function heartbeat(): Promise<boolean> {
	try {
		const r = await fetch("/api/public/health", { cache: "no-store", signal: AbortSignal.timeout(5000) });
		return r.ok;
	} catch {
		return false;
	}
}

/** Runs once, in the POS root. Keeps `useConn` fresh and drains the outbox. */
export function useSyncEngine(terminalId: string | undefined) {
	useEffect(() => {
		if (!terminalId) return;
		let stopped = false;
		let timer: ReturnType<typeof setTimeout>;
		let failures = 0;
		const conn = useConn.getState;

		(async () => {
			const since = await getMeta<number | null>("offlineSince");
			if (since) useConn.setState({ offlineSince: since });
			const max = await api<{ value?: number }>("/tenant/settings/pos.offline_max_hours", { noRedirect: true }).then((r) => Number(r.data?.value)).catch(() => NaN);
			if (max > 0) useConn.setState({ maxHours: max });
		})();

		async function refreshQueue() {
			const items = await outboxItems();
			useConn.setState({ queued: items.length, oldestMs: items[0] ? Date.now() - new Date(items[0].created_at).getTime() : 0 });
			return items.length;
		}

		async function tick() {
			if (stopped) return;
			const ok = await heartbeat();
			conn().setOnline(ok);
			let delay = 15_000;
			// Keep the offline sign-in roster fresh (at least every 3 hours).
			if (ok && (await rosterAge()) > 3 * 3_600_000) await pullRoster().catch(() => undefined);
			if (ok && (await refreshQueue()) > 0) {
				useConn.setState({ syncing: true });
				const r = await drainOutbox().catch(() => undefined);
				useConn.setState({ syncing: false });
				await refreshQueue();
				if (!r || r.stopped || r.remaining > 0) {
					failures++;
					delay = backoffMs(failures);
					if (r?.stopped === "network") conn().setOnline(false);
					useConn.setState({ lastError: r?.stopped === "auth" ? "Signed out: sign in again to finish syncing." : undefined });
				} else failures = 0;
			} else await refreshQueue();
			if (!stopped) timer = setTimeout(tick, delay);
		}

		const kick = () => { clearTimeout(timer); void tick(); };
		window.addEventListener("online", kick);
		window.addEventListener("offline", () => conn().setOnline(false));
		void tick();
		return () => {
			stopped = true;
			clearTimeout(timer);
			window.removeEventListener("online", kick);
		};
	}, [terminalId]);
}

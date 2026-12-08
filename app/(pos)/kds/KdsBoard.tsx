"use client";

import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { Undo2 } from "lucide-react";
import { useEffect, useState } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { api, describeError, setApiTerminalId } from "@/shared/api/client";
import { invalidateApi, useApiList } from "@/shared/api/hooks";
import { AccessGuard, useSession } from "@/shared/auth/session";
import { uuidv7 } from "@/shared/lib/uuid";
import { usePos } from "@/shared/pos/store";
import type { Row } from "@/shared/screens/types";
import { Button } from "@/shared/ui/Button";
import { Callout } from "@/shared/ui/Callout";
import { TicketCard } from "@/shared/ui/pos";
import { Field } from "@/shared/ui/Field";
import { Select } from "@/shared/ui/Select";
import { useAppToast } from "@/shared/ui/ToastContainer";

const useKds = create<{ locationId?: string; stationId?: string; set: (p: { locationId?: string; stationId?: string }) => void }>()(
	persist((set) => ({ set: (p) => set(p) }), { name: "kds-state" }),
);

const COLUMNS = [
	{ status: "new", title: "New", next: "in_progress", action: "Start" },
	{ status: "in_progress", title: "In progress", next: "ready", action: "Ready" },
	{ status: "ready", title: "Ready", next: "bumped", action: "Bump" },
] as const;

function Ticket({ t, now, onAdvance, busy }: { t: Row; now: number; onAdvance: (t: Row, status: string) => void; busy: boolean }) {
	const col = COLUMNS.find((c) => c.status === t.status)!;
	const mins = Math.max(0, Math.floor((now - new Date(t.created_at ?? t.fired_at ?? now).getTime()) / 60000));
	return (
		<TicketCard
			table={String(t.table_code ?? t.table ?? "—")}
			ticketNo={String(t.ticket_no ?? String(t.id).slice(0, 6))}
			course={t.course}
			minutes={mins}
			action={col.action}
			busy={busy}
			onAction={() => onAdvance(t, col.next)}
			items={((t.items ?? t.lines ?? []) as Row[]).map((i) => ({ qty: String(i.qty ?? 1).replace(/\.0+$/, ""), name: String(i.name ?? i.description), modifiers: (i.modifiers as (string | Row)[] | undefined)?.map((m) => (typeof m === "string" ? m : String(m.name ?? m.label))), notes: i.notes }))}
		/>
	);
}

export function KdsBoard() {
	const { can } = useSession();
	const toast = useAppToast();
	const qc = useQueryClient();
	const kds = useKds();
	const terminalId = usePos((s) => s.device?.terminalId);
	const [now, setNow] = useState(() => Date.now());
	const [busy, setBusy] = useState(false);
	const [lastBumped, setLastBumped] = useState<string>();
	const [key] = useState(uuidv7);

	useEffect(() => { setApiTerminalId(terminalId); return () => setApiTerminalId(undefined); }, [terminalId]);
	useEffect(() => { const t = setInterval(() => setNow(Date.now()), 15_000); return () => clearInterval(t); }, []);

	const locations = useApiList("/org/locations", { limit: 100 });
	const stations = useApiList("/fnb/stations", { location_id: kds.locationId, limit: 50 }, { enabled: !!kds.locationId });
	// No server push yet: poll every 4 s.
	const tickets = useApiList("/fnb/kitchen-tickets", { station_id: kds.stationId, limit: 100 }, { enabled: !!kds.stationId, refetchInterval: 4000 });
	const locs = locations.data?.items ?? [];
	const list: Row[] = tickets.data?.items ?? [];

	async function setStatus(t: Row, status: string) {
		setBusy(true);
		try {
			await api(`/fnb/kitchen-tickets/${t.id}/status`, { method: "POST", body: { status }, idempotencyKey: `${key}-${t.id}-${status}` });
			if (status === "bumped") setLastBumped(String(t.id));
			await invalidateApi(qc, "/fnb/kitchen-tickets");
		} catch (e) {
			toast.error(describeError(e));
		} finally {
			setBusy(false);
		}
	}

	return (
		<AccessGuard perm="fnb.kitchen" module="fnb">
			{!kds.stationId ? (
				<main className="flex min-h-dvh items-center justify-center p-4">
					<div className="w-full max-w-md space-y-5 rounded-2xl border border-text-200 bg-surface p-6">
						<h1 className="text-xl font-semibold">Kitchen display setup</h1>
						<Field label="Location"><Select value={kds.locationId ?? ""} onChange={(e) => kds.set({ locationId: e.target.value || undefined, stationId: undefined })} placeholder="Choose a location" options={locs.map((l) => ({ value: String(l.id), label: String(l.name) }))} /></Field>
						<Field label="Station"><Select value="" disabled={!kds.locationId} onChange={(e) => kds.set({ stationId: e.target.value || undefined })} placeholder="Choose a station" options={(stations.data?.items ?? []).map((s) => ({ value: String(s.id), label: String(s.name) }))} /></Field>
						<Link href="/dashboard" className="block text-sm text-text-500 underline">Back to Back Office</Link>
					</div>
				</main>
			) : (
				<div className="flex h-dvh flex-col">
					<header className="flex items-center justify-between gap-3 border-b border-text-200 bg-surface px-4 py-2">
						<h1 className="text-2xl font-bold">{(stations.data?.items ?? []).find((s) => String(s.id) === kds.stationId)?.name ?? "Kitchen"}</h1>
						<div className="flex items-center gap-2">
							{lastBumped && <Button variant="secondary" size="lg" leftIcon={<Undo2 />} disabled={busy} onClick={() => { void setStatus({ id: lastBumped }, "ready"); setLastBumped(undefined); }}>Recall last bumped</Button>}
							{can("fnb.manage") && <Button variant="neutral" size="lg" onClick={() => kds.set({ stationId: undefined })}>Change station</Button>}
						</div>
					</header>
					{tickets.isError && <Callout tone="danger" className="m-3">Can&apos;t refresh tickets: {describeError(tickets.error)}. Showing the last board.</Callout>}
					<div className="grid min-h-0 flex-1 gap-3 p-3 md:grid-cols-3">
						{COLUMNS.map((c) => {
							const items = list.filter((t) => t.status === c.status);
							return (
								<section key={c.status} aria-label={c.title} className="flex min-h-0 flex-col rounded-2xl bg-text-100 p-3">
									<h2 className="mb-3 text-xl font-bold">{c.title} <span className="tabular-nums opacity-60">({items.length})</span></h2>
									<ul className="min-h-0 flex-1 space-y-3 overflow-y-auto">{items.map((t) => <Ticket key={String(t.id)} t={t} now={now} busy={busy} onAdvance={setStatus} />)}</ul>
								</section>
							);
						})}
					</div>
				</div>
			)}
		</AccessGuard>
	);
}

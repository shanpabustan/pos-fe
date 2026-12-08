"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Link2, Unplug } from "lucide-react";
import { useState } from "react";
import { api, describeError } from "@/shared/api/client";
import { invalidateApi, useApiList } from "@/shared/api/hooks";
import { Gate } from "@/shared/auth/session";
import { formatDateTime } from "@/shared/lib/format";
import { uuidv7 } from "@/shared/lib/uuid";
import { PairingCodeDialog } from "@/shared/screens/PairingCodeDialog";
import type { Row } from "@/shared/screens/types";
import { Button } from "@/shared/ui/Button";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { Table, type TableColumn } from "@/shared/ui/Table";
import { useAppToast } from "@/shared/ui/ToastContainer";

/** Pair a device to a terminal, see the device that is paired, and revoke it. */
export function TerminalDevices({ terminal }: { terminal: Row }) {
	const toast = useAppToast();
	const qc = useQueryClient();
	const path = `/org/terminals/${terminal.id}/devices`;
	const devices = useApiList(path, { limit: 10 });
	const [pairing, setPairing] = useState(false);
	const [revoking, setRevoking] = useState<Row>();
	const cols: TableColumn<Row>[] = [
		{ key: "n", header: "Device", cell: (d) => d.name ?? d.device_name },
		{ key: "v", header: "App", cell: (d) => d.app_version ?? "–" },
		{ key: "p", header: "Paired", cell: (d) => formatDateTime(d.paired_at) },
		{ key: "s", header: "Last seen", cell: (d) => formatDateTime(d.last_seen_at) },
		{ key: "x", header: <span className="sr-only">Revoke</span>, align: "right", cell: (d) => !d.revoked_at && <Gate perm="org.manage"><Button size="xs" variant="ghost" tone="destructive" leftIcon={<Unplug />} onClick={() => setRevoking(d)}>Revoke</Button></Gate> },
	];
	return (
		<section className="space-y-3 rounded-xl border border-text-200 p-4">
			<div className="flex items-center justify-between gap-2">
				<h3 className="text-sm font-semibold text-text-900">Devices</h3>
				<Gate perm="org.manage">
					<Button size="sm" leftIcon={<Link2 />} onClick={() => setPairing(true)} disabled={terminal.status === "retired"}>
						Pair device
					</Button>
				</Gate>
			</div>
			<Table caption="Devices" columns={cols} rows={(devices.data?.items ?? []).filter((d) => !d.revoked_at)} loading={devices.isLoading} getRowKey={(d, i) => String(d.id ?? i)} empty={<p className="text-sm text-text-500">No device is paired. Pairing activates a pending terminal.</p>} />
			{pairing && <PairingCodeDialog pairPath={`/org/terminals/${terminal.id}/pairing-code`} label={`${terminal.code} ${terminal.name ?? ""}`} onClose={() => setPairing(false)} onCreated={() => void invalidateApi(qc, path, "/org/locations")} />}
			<ConfirmDialog open={!!revoking} onCancel={() => setRevoking(undefined)} tone="danger" title="Revoke this device?" description={`“${revoking?.name ?? revoking?.device_name}” is signed out immediately and can't sell until it is paired again.`} notice="Sales still waiting to sync on that till will send when it is paired again." confirmLabel="Revoke"
				onConfirm={async () => { try { await api(`/org/devices/${revoking!.id}/revoke`, { method: "POST", idempotencyKey: uuidv7() }); await invalidateApi(qc, path); toast.success("Device revoked."); setRevoking(undefined); } catch (e) { toast.error(describeError(e)); throw e; } }} />
		</section>
	);
}

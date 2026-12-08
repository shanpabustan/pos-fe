"use client";

import { useState } from "react";
import { useApiList } from "@/shared/api/hooks";
import { useScope } from "@/shared/auth/scope";
import { AccessGuard } from "@/shared/auth/session";
import { ResourceScreen } from "@/shared/screens/ResourceScreen";
import type { ResourceConfig, Row } from "@/shared/screens/types";
import { EmptyState } from "@/shared/ui/EmptyState";
import { Field } from "@/shared/ui/Field";
import { Select } from "@/shared/ui/Select";
import { TerminalDevices } from "./PairingCode";

const patch = (status: string) => (r: Row) => ({ status, version: r.version });

function config(locationId: string): ResourceConfig {
	return {
		title: "Terminals",
		description: "Tills and kitchen screens. Open a terminal and use Pair device: a new terminal becomes active when its till pairs.",
		path: `/org/locations/${locationId}/terminals`,
		guard: { perm: "org.manage" },
		search: false,
		columns: [{ key: "code", header: "Code", kind: "mono" }, { key: "name", header: "Name" }, { key: "status", header: "Status", kind: "status" }, { key: "last_seen_at", header: "Last seen", kind: "datetime" }],
		create: { guard: { perm: "org.manage" }, label: "Add terminal", fields: [{ name: "code", label: "Code", required: true, helper: "e.g. POS-01" }, { name: "name", label: "Name", required: true }] },
		edit: { guard: { perm: "org.manage" }, path: (r) => `/org/terminals/${r.id}`, fields: [{ name: "name", label: "Name", required: true }] },
		actions: [
			{ label: "Retire", destructive: true, guard: { perm: "org.manage" }, when: (r) => r.status !== "retired", method: "PATCH", path: (r) => `/org/terminals/${r.id}`, body: patch("retired"), confirm: { title: "Retire this terminal?", notice: "A retired terminal can't sell. This can't be undone." }, success: "Terminal retired." },
		],
		detail: (r) => <TerminalDevices terminal={r} />,
	};
}

export function Terminals() {
	const scope = useScope((s) => s.locationId);
	const locs = useApiList("/org/locations", { limit: 200 });
	const [choice, setChoice] = useState("");
	const list = locs.data?.items ?? [];
	const location = choice || scope || (list.length === 1 ? String(list[0].id) : "");
	return (
		<AccessGuard perm="org.manage">
			<div className="space-y-5">
				<div className="max-w-xs">
					<Field label="Location"><Select value={location} onChange={(e) => setChoice(e.target.value)} placeholder="Choose a location" options={list.map((l) => ({ value: String(l.id), label: String(l.name) }))} /></Field>
				</div>
				{location ? <ResourceScreen key={location} config={config(location)} /> : <EmptyState title="Choose a location" description="Terminals belong to a location." />}
			</div>
		</AccessGuard>
	);
}

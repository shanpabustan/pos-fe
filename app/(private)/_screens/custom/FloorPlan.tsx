"use client";

import { useState } from "react";
import { useApiList } from "@/shared/api/hooks";
import { useScope } from "@/shared/auth/scope";
import { AccessGuard } from "@/shared/auth/session";
import { cn } from "@/shared/lib/cn";
import type { Row } from "@/shared/screens/types";
import { EmptyState } from "@/shared/ui/EmptyState";
import { Select } from "@/shared/ui/Select";
import { Tabs } from "@/shared/ui/Tabs";

const STATUS: Record<string, { label: string; cls: string }> = {
	available: { label: "Available", cls: "border-green-300 bg-green-50 text-green-800" },
	occupied: { label: "Occupied", cls: "border-blue-300 bg-blue-50 text-blue-800" },
	reserved: { label: "Reserved", cls: "border-amber-300 bg-amber-50 text-amber-800" },
	dirty: { label: "Dirty", cls: "border-text-300 bg-text-100 text-text-700" },
	blocked: { label: "Blocked", cls: "border-red-300 bg-red-50 text-red-800" },
};

/** The dining room as drawn from each table's pos_x / pos_y. Edit positions in Tables. */
export function FloorPlan() {
	const scope = useScope((s) => s.locationId);
	const locations = useApiList("/org/locations", { limit: 200 });
	const [choice, setChoice] = useState(scope ?? "");
	const [area, setArea] = useState("");
	const locs = locations.data?.items ?? [];
	// One location: use it. Otherwise wait for a choice.
	const location = choice || (locs.length === 1 ? String(locs[0].id) : "");
	const setLocation = setChoice;

	const tables = useApiList("/fnb/tables", { location_id: location, limit: 200 }, { enabled: !!location, refetchInterval: 15_000 });
	const areas = useApiList("/fnb/areas", { location_id: location, limit: 50 }, { enabled: !!location });
	const areaList: Row[] = areas.data?.items ?? [];
	const activeArea = area || String(areaList[0]?.id ?? "");
	const shown: Row[] = (tables.data?.items ?? []).filter((t) => !activeArea || String(t.area_id) === activeArea);
	const maxX = Math.max(600, ...shown.map((t) => Number(t.pos_x ?? 0) + 120));
	const maxY = Math.max(360, ...shown.map((t) => Number(t.pos_y ?? 0) + 120));

	return (
		<AccessGuard anyPerm={["fnb.serve", "fnb.manage"]} module="fnb">
			<div className="space-y-5">
				<div className="flex flex-wrap items-end justify-between gap-3">
					<div className="space-y-1">
						<h2 className="text-2xl font-semibold tracking-tight text-text-900">Floor plan</h2>
						<p className="text-sm text-text-500">Live table status, refreshed every 15 seconds. Set positions on the Tables screen.</p>
					</div>
					{locs.length > 1 && <Select aria-label="Location" className="w-56" value={location} onChange={(e) => { setLocation(e.target.value); setArea(""); }} placeholder="Choose a location" options={locs.map((l) => ({ value: String(l.id), label: String(l.name) }))} />}
				</div>
				{!location ? <EmptyState title="Choose a location" description="Pick a location to see its tables." /> : (
					<section className="space-y-4 rounded-xl border border-text-200 bg-surface p-4">
						{areaList.length > 0 && <Tabs variant="track" size="sm" aria-label="Dining area" value={activeArea} onValueChange={setArea} items={areaList.map((a) => ({ value: String(a.id), label: String(a.name) }))} />}
						<ul className="flex flex-wrap gap-3 text-xs text-text-600" aria-label="Legend">
							{Object.entries(STATUS).map(([k, v]) => <li key={k} className="flex items-center gap-1.5"><span className={cn("size-3 rounded border", v.cls)} />{v.label}</li>)}
						</ul>
						{shown.length === 0 ? <EmptyState title="No tables here" description="Add tables from the Tables screen." /> : (
							<div className="overflow-auto rounded-lg border border-dashed border-text-200 bg-canvas">
								<div className="relative" style={{ width: maxX, height: maxY }}>
									{shown.map((t) => {
										const s = STATUS[String(t.status)] ?? STATUS.available;
										return (
											<div key={String(t.id)} className={cn("absolute flex size-24 flex-col items-center justify-center rounded-xl border-2 text-center", s.cls)} style={{ left: Number(t.pos_x ?? 0), top: Number(t.pos_y ?? 0) }}>
												<span className="text-lg font-bold">{String(t.code)}</span>
												<span className="text-xs">{s.label}</span>
												{t.seats ? <span className="text-xs opacity-80">{String(t.seats)} seats</span> : null}
											</div>
										);
									})}
								</div>
							</div>
						)}
					</section>
				)}
			</div>
		</AccessGuard>
	);
}

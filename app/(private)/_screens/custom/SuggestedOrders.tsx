"use client";

import Link from "next/link";
import { Sparkles } from "lucide-react";
import { useState } from "react";
import { describeError } from "@/shared/api/client";
import { useApiMutation } from "@/shared/api/hooks";
import { useScope } from "@/shared/auth/scope";
import { AccessGuard } from "@/shared/auth/session";
import { FormField } from "@/shared/screens/form";
import type { Row } from "@/shared/screens/types";
import { Button } from "@/shared/ui/Button";
import { Callout } from "@/shared/ui/Callout";
import { EmptyState } from "@/shared/ui/EmptyState";
import { StatusBadge } from "@/shared/ui/StatusBadge";
import { useAppToast } from "@/shared/ui/ToastContainer";

/** Turns replenishment status into draft purchase orders for review. */
export function SuggestedOrders() {
	const toast = useAppToast();
	const scope = useScope((s) => s.locationId);
	const [location, setLocation] = useState(scope ?? "");
	const [created, setCreated] = useState<Row[]>();
	const make = useApiMutation<Row, Row[] | { purchase_orders?: Row[] }>({
		method: "POST",
		path: "/purchasing/suggested-orders",
		invalidate: ["/purchasing/purchase-orders"],
		onSuccess: (r) => setCreated(Array.isArray(r) ? r : (r.purchase_orders ?? [])),
	});
	return (
		<AccessGuard perm="purchasing.manage">
			<div className="max-w-3xl space-y-5">
				<div className="space-y-1">
					<h2 className="text-2xl font-semibold tracking-tight text-text-900">Suggested orders</h2>
					<p className="text-sm text-text-500">Create draft purchase orders for everything at or below its reorder point. Nothing is sent to suppliers until you approve each order.</p>
				</div>
				<div className="flex flex-wrap items-end gap-3 rounded-xl border border-text-200 bg-surface p-5">
					<div className="min-w-64 flex-1">
						<FormField def={{ name: "location_id", label: "Location", type: "lookup", lookup: { path: "/org/locations" }, required: true }} value={location} onChange={(v) => setLocation(String(v))} />
					</div>
					<Button leftIcon={<Sparkles />} loading={make.isPending} onClick={() => (location ? make.mutate({ body: { location_id: location } }, { onError: (e) => toast.error(describeError(e)) }) : toast.error("Pick a location first."))}>
						Create suggested orders
					</Button>
				</div>
				{created &&
					(created.length === 0 ? (
						<EmptyState title="Nothing to order" description="Every item at this location is above its reorder point." />
					) : (
						<div className="space-y-3">
							<Callout tone="success">{created.length} draft purchase {created.length === 1 ? "order" : "orders"} created.</Callout>
							<ul className="divide-y divide-text-100 rounded-xl border border-text-200 bg-surface">
								{created.map((po, i) => (
									<li key={String(po.id ?? i)} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
										<span className="font-medium text-text-900">{po.doc_no ?? po.id}</span>
										<span className="text-text-500">{po.supplier_name ?? po.supplier_id}</span>
										<StatusBadge status={String(po.status ?? "draft")} size="sm" />
									</li>
								))}
							</ul>
							<Link href="/purchasing/purchase-orders?status=draft" className="text-sm font-semibold text-brand-fg hover:underline">
								Review draft orders
							</Link>
						</div>
					))}
			</div>
		</AccessGuard>
	);
}

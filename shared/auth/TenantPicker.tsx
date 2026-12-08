// shared/auth/TenantPicker.tsx — lists a user's memberships; picking one calls
// /auth/switch-tenant. Used after login (when no tenant was implied) and by
// "Switch organisation" in the user menu.
"use client";

import { Building2, ChevronRight } from "lucide-react";
import { Badge } from "@/shared/ui/Badge";
import { StatusBadge } from "@/shared/ui/StatusBadge";

export type Membership = {
	tenant_id?: string;
	id?: string;
	tenant_name?: string;
	tenant_slug?: string;
	status?: string;
	default_location_name?: string;
	tenant?: { id?: string; name?: string; slug?: string; status?: string };
	default_location?: { name?: string };
};

export const membershipTenantId = (m: Membership) => m.tenant_id ?? m.tenant?.id ?? m.id ?? "";

export function TenantPicker({
	memberships,
	onPick,
	busyId,
}: {
	memberships: Membership[];
	onPick: (tenantId: string) => void;
	busyId?: string;
}) {
	return (
		<ul className="space-y-2" aria-label="Organisations">
			{memberships.map((m) => {
				const id = membershipTenantId(m);
				const name = m.tenant_name ?? m.tenant?.name ?? "Organisation";
				const slug = m.tenant_slug ?? m.tenant?.slug;
				const status = m.status ?? m.tenant?.status;
				const loc = m.default_location_name ?? m.default_location?.name;
				return (
					<li key={id}>
						<button
							type="button"
							disabled={!!busyId}
							onClick={() => onPick(id)}
							className="flex w-full cursor-pointer items-center gap-3 rounded-xl border border-text-200 bg-surface p-3 text-left transition-colors hover:border-brand/40 hover:bg-brand-subtle focus-visible:outline-2 focus-visible:outline-brand disabled:cursor-wait disabled:opacity-60"
						>
							<span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand-subtle text-brand-fg">
								<Building2 size={20} aria-hidden />
							</span>
							<span className="min-w-0 flex-1">
								<span className="block truncate text-sm font-semibold text-text-900">{name}</span>
								<span className="block truncate text-xs text-text-500">
									{[slug, loc && `Default: ${loc}`].filter(Boolean).join(" · ")}
								</span>
							</span>
							{status && (status === "active" ? <Badge tone="success">Active</Badge> : <StatusBadge status={status} size="sm" />)}
							<ChevronRight size={16} className="text-text-400" aria-hidden />
						</button>
					</li>
				);
			})}
		</ul>
	);
}

// shared/layout/AppShell.tsx — the signed-in app's frame: sidebar, header, content.
// Used by app/(private)/layout.tsx. The menu is filtered by the user's
// permissions and modules (filterNav), so users only ever see what they can use.
// The sidebar, the ⌘K palette and the landing page all read that one filtered
// menu. The user, location scope and tenant come from /auth/me.
"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Building2, Lock, LogOut, Mail, MapPin, Menu, Repeat, Search, Settings, ShieldCheck } from "lucide-react";
import { authApi, describeError, isApiError } from "@/shared/api/client";
import { useApiList } from "@/shared/api/hooks";
import { useScope } from "@/shared/auth/scope";
import { signOut, useSession, userDisplayName } from "@/shared/auth/session";
import { TenantPicker, type Membership } from "@/shared/auth/TenantPicker";
import { cn } from "@/shared/lib/cn";
import { readBool, writeBool } from "@/shared/lib/useMediaQuery";
import { useProfileStore } from "@/shared/stores/profileStore";
import { AppHeader } from "@/shared/ui/AppHeader";
import { Button, IconButton } from "@/shared/ui/Button";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { Dialog } from "@/shared/ui/Dialog";
import { Select } from "@/shared/ui/Select";
import { StatusScreen } from "@/shared/ui/StatusScreen";
import { ThemeToggle } from "@/shared/ui/ThemeToggle";
import { useAppToast } from "@/shared/ui/ToastContainer";
import { UserMenu } from "@/shared/ui/UserMenu";
import { CommandPalette } from "./CommandPalette";
import { APP_HOME, NAV_SECTIONS, filterNav, getPageMeta } from "./navigation";
import Sidebar from "./Sidebar";
import { SupportBanner } from "./SupportBanner";

type LocationRow = { id: string; code?: string; name: string };

/** Tenant and branch switcher at the top of the sidebar. One branch: no picker, just its name. */
function TenantBranch({ rail, tenant }: { rail: boolean; tenant?: string }) {
	const { data } = useApiList<LocationRow>("/org/locations", { limit: 200 });
	const locationId = useScope((s) => s.locationId);
	const setLocationId = useScope((s) => s.setLocationId);
	const locations = data?.items ?? [];

	if (rail)
		return (
			<span title={tenant} className="flex size-9 items-center justify-center rounded-lg bg-brand-subtle text-brand-fg">
				<Building2 className="size-4" aria-hidden />
			</span>
		);
	return (
		<div className="space-y-2">
			<div className="flex items-center gap-2.5">
				<span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-subtle text-brand-fg"><Building2 className="size-4" aria-hidden /></span>
				<div className="min-w-0 leading-tight">
					<p className="truncate text-sm font-semibold text-text-900">{tenant ?? "Organisation"}</p>
					<p className="truncate text-xs text-text-500">{locations.length === 1 ? locations[0].name : locationId ? (locations.find((l) => l.id === locationId)?.name ?? "Branch") : "All branches"}</p>
				</div>
			</div>
			{/* One location: it is the scope, so there is nothing to choose. */}
			{locations.length > 1 && (
				<Select
					aria-label="Branch"
					value={locationId ?? ""}
					onChange={(e) => setLocationId(e.target.value || undefined)}
					placeholder="All branches"
					options={locations.map((l) => ({ value: l.id, label: l.code ? `${l.code} · ${l.name}` : l.name }))}
				/>
			)}
		</div>
	);
}

export default function AppShell({ children }: { children: ReactNode }) {
	const pathname = usePathname();
	const toast = useAppToast();
	const router = useRouter();
	const qc = useQueryClient();
	const resetScope = useScope((s) => s.reset);
	const { title, breadcrumb } = getPageMeta(pathname);
	const avatarSrc = useProfileStore((s) => s.avatarSrc);
	const setAvatarSrc = useProfileStore((s) => s.setAvatarSrc);
	const { me, allowed, isLoading, error: sessionError } = useSession();
	const [signOutOpen, setSignOutOpen] = useState(false);
	const [switchOpen, setSwitchOpen] = useState(false);
	const [memberships, setMemberships] = useState<Membership[]>();
	const [picking, setPicking] = useState<string>();
	const [collapsed, setCollapsed] = useState(false);
	const [mobileOpen, setMobileOpen] = useState(false);
	const [paletteOpen, setPaletteOpen] = useState(false);

	// Only what the user can use. One filtered list feeds the sidebar, the palette and the landing page.
	const sections = useMemo(() => (isLoading ? [] : filterNav(NAV_SECTIONS, allowed)), [allowed, isLoading]);

	// Remembered per user (localStorage, guarded): read after mount so server and client markup match.
	useEffect(() => {
		// eslint-disable-next-line react-hooks/set-state-in-effect
		setCollapsed(readBool("sidebar-collapsed", false));
	}, []);
	const toggleCollapsed = () => setCollapsed((c) => { writeBool("sidebar-collapsed", !c); return !c; });
	// The drawer closes when you navigate.
	useEffect(() => {
		// eslint-disable-next-line react-hooks/set-state-in-effect
		setMobileOpen(false);
	}, [pathname]);
	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
				e.preventDefault();
				setPaletteOpen((o) => !o);
			}
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, []);

	async function doSignOut() {
		await signOut();
		setAvatarSrc(undefined);
		qc.clear();
		resetScope();
		setSignOutOpen(false);
		router.replace("/login");
	}

	async function openSwitch() {
		setSwitchOpen(true);
		setMemberships(undefined);
		try {
			const r = await authApi<Membership[] | { memberships: Membership[] }>("/tenants");
			setMemberships(Array.isArray(r.data) ? r.data : r.data.memberships);
		} catch (e) {
			toast.error(describeError(e));
			setSwitchOpen(false);
		}
	}

	async function switchTo(tenantId: string) {
		setPicking(tenantId);
		try {
			await authApi("/switch-tenant", { method: "POST", body: { tenant_id: tenantId } });
			// All query caches and stores are cleared: data must never leak between tenants.
			qc.clear();
			resetScope();
			setSwitchOpen(false);
			router.replace("/");
			router.refresh();
		} catch (e) {
			toast.error(describeError(e));
		} finally {
			setPicking(undefined);
		}
	}

	// A platform admin acting inside this tenant (Frontend-Build.md §11.4).
	const support = !!me?.support_session_id;
	const CONSOLE_ORIGIN = process.env.NEXT_PUBLIC_CONSOLE_ORIGIN || (typeof window !== "undefined" ? window.location.origin : "");
	async function endSupport() {
		// Ending is done by the console (platform tokens only work there): ask the tab that opened us.
		window.opener?.postMessage({ type: "support:end", id: me?.support_session_id }, CONSOLE_ORIGIN);
		await signOut();
		qc.clear();
		resetScope();
		router.replace("/login");
	}

	// TENANT_INACTIVE: the account is suspended (for example for an overdue payment). Block everything.
	if (isApiError(sessionError) && sessionError.code === "TENANT_INACTIVE") {
		return (
			<StatusScreen
				fullPage
				icon={Lock}
				tone="danger"
				code="403"
				title="Account suspended"
				message={sessionError.message || "This account is suspended. Contact your administrator to restore access."}
				actions={<Button variant="neutral" onClick={doSignOut}>Sign out</Button>}
			/>
		);
	}

	const name = userDisplayName(me);
	const multiTenant = (memberships?.length ?? 2) > 1;

	return (
		<div className={cn("min-h-dvh bg-canvas", support && "pt-10")}>
			{me && support && <SupportBanner me={me} onEnd={endSupport} />}
			<a href="#main" className="sr-only z-[70] rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
				Skip to content
			</a>

			<Sidebar
				sections={sections}
				collapsed={collapsed}
				onToggleCollapsed={toggleCollapsed}
				mobileOpen={mobileOpen}
				onMobileClose={() => setMobileOpen(false)}
				offsetTop={support}
				top={(rail) => <TenantBranch rail={rail} tenant={me?.tenant_name} />}
				footer={(rail) => (
					<UserMenu
						name={name}
						avatarSrc={avatarSrc}
						role={me?.tenant_name}
						handle={me?.user.email}
						side="top"
						align="start"
						compact={rail}
						block
						details={[
							{ icon: Mail, label: "Email", value: me?.user.email ?? "–" },
							{ icon: Building2, label: "Organisation", value: me?.tenant_name ?? "–" },
							{ icon: MapPin, label: "Branches", value: me?.location_scope?.length ? `${me.location_scope.length} assigned` : "All" },
							{ icon: ShieldCheck, label: "Permissions", value: `${me?.permissions.length ?? 0} granted` },
						]}
						actions={[
							{ icon: Settings, label: "Profile settings", href: "/profile", chevron: true },
							...(support ? [] : [{ icon: Repeat, label: "Switch organisation", onClick: openSwitch }]),
							{ icon: LogOut, label: "Sign Out", onClick: () => setSignOutOpen(true) },
						]}
					/>
				)}
			/>

			<div className={cn("flex min-h-dvh min-w-0 flex-col transition-[padding] duration-200 motion-reduce:transition-none", collapsed ? "lg:pl-16" : "lg:pl-[260px]")}>
				<AppHeader
					sticky
					className={cn("min-h-16 gap-3 border-b border-text-200 bg-surface/85 px-4 py-1 backdrop-blur-sm sm:px-6", support && "top-10")}
					leading={<IconButton variant="neutral" icon={<Menu />} aria-label="Open menu" className="lg:hidden" onClick={() => setMobileOpen(true)} />}
					title={title}
					breadcrumb={breadcrumb}
					homeHref={APP_HOME}
					actions={
						<>
							<button
								type="button"
								onClick={() => setPaletteOpen(true)}
								className="hidden h-9 cursor-pointer items-center gap-2 rounded-lg border border-text-200 bg-surface px-3 text-sm text-text-500 transition-colors hover:border-text-300 hover:text-text-700 focus-visible:outline-2 focus-visible:outline-brand sm:flex"
							>
								<Search className="size-4" aria-hidden /> Search pages
								<kbd className="ml-2 rounded border border-text-200 px-1.5 text-xs">Ctrl K</kbd>
							</button>
							<IconButton variant="neutral" icon={<Search />} aria-label="Search pages" className="sm:hidden" onClick={() => setPaletteOpen(true)} />
							<ThemeToggle />
						</>
					}
				/>
				<main id="main" tabIndex={-1} className="mx-auto w-full max-w-[1440px] flex-1 p-4 outline-none sm:p-6">
					{children}
				</main>
			</div>

			<CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} sections={sections} />

			<Dialog
				open={switchOpen}
				onClose={() => setSwitchOpen(false)}
				size="md"
				title="Switch organisation"
				description="Switching clears everything on screen and loads the other organisation."
				footer={<Button variant="neutral" onClick={() => setSwitchOpen(false)}>Cancel</Button>}
			>
				{!memberships ? (
					<p className="py-6 text-center text-sm text-text-500">Loading organisations…</p>
				) : !multiTenant ? (
					<p className="py-6 text-center text-sm text-text-500">You only belong to one organisation.</p>
				) : (
					<TenantPicker memberships={memberships} onPick={switchTo} busyId={picking} />
				)}
			</Dialog>

			<ConfirmDialog
				open={signOutOpen}
				onCancel={() => setSignOutOpen(false)}
				onConfirm={doSignOut}
				tone="warning"
				icon={LogOut}
				title="Sign out?"
				description="You'll be returned to the sign-in page. Unsaved changes on this page will be lost."
				confirmLabel="Sign out"
			/>
		</div>
	);
}

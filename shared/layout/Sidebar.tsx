// shared/layout/Sidebar.tsx — the app's main navigation (SKILL.md §3).
//
// • Desktop: collapsible, 260 px expanded or a 64 px icon rail. The rail shows a
//   tooltip per item and opens groups as flyouts.
// • Below 1024 px it is an off-canvas drawer opened from the header.
// • Items come already filtered by permission (filterNav), so nothing here
//   decides who may see what: a group with no visible children is simply absent.
// • Top slot: tenant and branch switcher. Bottom slot: the user menu.
"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { ChevronDown, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import { cn } from "@/shared/lib/cn";
import { useMediaQuery } from "@/shared/lib/useMediaQuery";
import { isActive, type NavItem, type NavSection } from "./navigation";

export type SidebarProps = {
	sections: NavSection[];
	collapsed: boolean;
	onToggleCollapsed: () => void;
	mobileOpen: boolean;
	onMobileClose: () => void;
	/** Leaves room for a banner pinned to the top of the window (support session). */
	offsetTop?: boolean;
	brand?: string;
	/** Tenant and branch switcher. */
	top?: (rail: boolean) => ReactNode;
	/** User menu. */
	footer?: (rail: boolean) => ReactNode;
};

const row = "relative flex h-10 w-full cursor-pointer items-center gap-3 rounded-lg px-3 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-brand";
const idle = "text-text-600 hover:bg-text-50 hover:text-text-900";
const on = "bg-brand-subtle font-semibold text-brand-fg before:absolute before:inset-y-2 before:left-0 before:w-1 before:rounded-r before:bg-brand";

function Tip({ children }: { children: ReactNode }) {
	return (
		<span role="tooltip" className="pointer-events-none absolute left-full top-1/2 z-10 ml-3 -translate-y-1/2 whitespace-nowrap rounded-md bg-text-900 px-2 py-1 text-xs font-medium text-surface opacity-0 shadow-md transition-opacity group-hover/tip:opacity-100 group-focus-within/tip:opacity-100">
			{children}
		</span>
	);
}

function Item({ item, rail, pathname, onNavigate }: { item: NavItem; rail: boolean; pathname: string; onNavigate: () => void }) {
	const Icon = item.icon;
	const active = isActive(pathname, item);
	const [openPref, setOpenPref] = useState<boolean>();
	const label = <span className={cn("min-w-0 flex-1 truncate text-left", rail && "sr-only")}>{item.label}</span>;

	if (item.href) {
		return (
			<li className="group/tip relative">
				<Link href={item.href} onClick={onNavigate} aria-current={pathname === item.href ? "page" : undefined} className={cn(row, active ? on : idle, rail && "justify-center px-0")}>
					<Icon className="size-5 shrink-0" aria-hidden />
					{label}
				</Link>
				{rail && <Tip>{item.label}</Tip>}
			</li>
		);
	}

	const children = item.children ?? [];
	const open = openPref ?? active;

	// Icon rail: the group opens as a flyout beside it (hover or keyboard focus).
	if (rail) {
		return (
			<li className="group/fly relative">
				<button type="button" aria-haspopup="true" className={cn(row, active ? on : idle, "justify-center px-0")}>
					<Icon className="size-5 shrink-0" aria-hidden />
					<span className="sr-only">{item.label}</span>
				</button>
				<div className="invisible absolute left-full top-0 z-30 pl-3 opacity-0 transition-opacity group-focus-within/fly:visible group-focus-within/fly:opacity-100 group-hover/fly:visible group-hover/fly:opacity-100">
					<div className="w-56 rounded-xl border border-text-200 bg-surface p-2 shadow-lg">
						<p className="px-2 pb-1.5 pt-1 text-xs font-semibold uppercase tracking-wide text-text-400">{item.label}</p>
						<ul>
							{children.map((c) => (
								<li key={c.href}>
									<Link href={c.href} onClick={onNavigate} aria-current={pathname === c.href ? "page" : undefined} className={cn("block rounded-md px-2 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-brand", pathname === c.href ? "bg-brand-subtle font-semibold text-brand-fg" : "text-text-700 hover:bg-text-50")}>
										{c.label}
									</Link>
								</li>
							))}
						</ul>
					</div>
				</div>
			</li>
		);
	}

	return (
		<li>
			<button type="button" aria-expanded={open} onClick={() => setOpenPref(!open)} className={cn(row, active ? "font-semibold text-brand-fg hover:bg-text-50" : idle)}>
				<Icon className="size-5 shrink-0" aria-hidden />
				{label}
				<ChevronDown className={cn("size-4 shrink-0 text-text-400 transition-transform", open && "rotate-180")} aria-hidden />
			</button>
			{open && (
				<ul className="ml-[1.4rem] mt-0.5 space-y-0.5 border-l border-text-200 pl-3">
					{children.map((c) => (
						<li key={c.href}>
							<Link href={c.href} onClick={onNavigate} aria-current={pathname === c.href ? "page" : undefined} className={cn("relative block rounded-md px-3 py-1.5 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-brand", pathname === c.href ? "bg-brand-subtle font-semibold text-brand-fg" : "text-text-600 hover:bg-text-50 hover:text-text-900")}>
								{c.label}
							</Link>
						</li>
					))}
				</ul>
			)}
		</li>
	);
}

export default function Sidebar({ sections, collapsed, onToggleCollapsed, mobileOpen, onMobileClose, offsetTop, brand = "POS / MMS", top, footer }: SidebarProps) {
	const pathname = usePathname();
	const desktop = useMediaQuery("(min-width: 1024px)");
	// The rail only exists on desktop: the mobile drawer is always full width.
	const rail = collapsed && desktop;

	return (
		<>
			{mobileOpen && <div aria-hidden onClick={onMobileClose} className={cn("fixed inset-0 z-40 bg-black/40 lg:hidden", offsetTop && "top-10")} />}
			<aside
				aria-label="Sidebar"
				className={cn(
					"fixed left-0 z-50 flex flex-col border-r border-text-200 bg-surface transition-[width,translate] duration-200 ease-out motion-reduce:transition-none",
					offsetTop ? "top-10 h-[calc(100dvh-2.5rem)]" : "top-0 h-dvh",
					"w-[260px]",
					collapsed ? "lg:w-16" : "lg:w-[260px]",
					mobileOpen ? "translate-x-0 shadow-xl" : "-translate-x-full lg:translate-x-0",
				)}
			>
				{/* Brand */}
				<div className={cn("flex h-16 shrink-0 items-center gap-3 border-b border-text-100 px-4", rail && "justify-center px-0")}>
					<Link href="/" className="flex min-w-0 items-center gap-3 outline-none focus-visible:ring-2 focus-visible:ring-brand" aria-label={`${brand} home`}>
						<span className="relative size-8 min-w-8">
							<Image src="/Bakawan_Logo.png" alt="" fill sizes="32px" className="object-contain" priority />
						</span>
						{!rail && <span className="truncate text-sm font-bold text-text-900">{brand}</span>}
					</Link>
					{!rail && (
						<>
							<button type="button" onClick={onToggleCollapsed} aria-label="Collapse sidebar" className="ml-auto hidden size-8 cursor-pointer items-center justify-center rounded-lg text-text-500 hover:bg-text-100 focus-visible:ring-2 focus-visible:ring-brand lg:flex">
								<PanelLeftClose className="size-4" />
							</button>
							<button type="button" onClick={onMobileClose} aria-label="Close menu" className="ml-auto flex size-8 cursor-pointer items-center justify-center rounded-lg text-text-500 hover:bg-text-100 lg:hidden">
								<X className="size-4" />
							</button>
						</>
					)}
				</div>

				{/* Tenant and branch */}
				{top && <div className={cn("shrink-0 border-b border-text-100 p-3", rail && "flex justify-center px-2")}>{top(rail)}</div>}

				{/* Navigation */}
				<nav aria-label="Main" className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden p-2">
					{sections.map((section) => (
						<div key={section.title} className="mb-2">
							{rail ? <span aria-hidden className="mx-auto my-2 block h-px w-6 bg-text-200" /> : <p className="px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wider text-text-400">{section.title}</p>}
							<ul className="space-y-0.5">
								{section.items.map((item) => (
									<Item key={item.label} item={item} rail={rail} pathname={pathname} onNavigate={onMobileClose} />
								))}
							</ul>
						</div>
					))}
				</nav>

				{/* User */}
				<div className={cn("shrink-0 border-t border-text-100 p-2", rail && "flex flex-col items-center gap-1")}>
					{rail && (
						<button type="button" onClick={onToggleCollapsed} aria-label="Expand sidebar" className="mb-1 flex size-9 cursor-pointer items-center justify-center rounded-lg text-text-500 hover:bg-text-100 focus-visible:ring-2 focus-visible:ring-brand">
							<PanelLeftOpen className="size-4" />
						</button>
					)}
					{footer?.(rail)}
				</div>
			</aside>
		</>
	);
}

// shared/ui/pos.tsx — touch components for the POS and KDS (Frontend-Build.md §8.2):
// NumericKeypad, ProductTile, ChangeDue, TableTile, TicketCard, SyncStatusPill.
// They follow the "touch" density: 48 px minimum targets, 64 px for primary
// actions, tabular numerals for every amount, and a text label next to every
// colour so status never relies on colour alone.
"use client";

import { ChevronRight, Cloud, CloudOff, Delete, Wifi } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/shared/lib/cn";
import { formatMoney } from "@/shared/lib/money";
import { Button } from "./Button";

/* ── NumericKeypad ───────────────────────────────────────────────────── */

/**
 * On-screen keypad for PINs, quantities and cash. `value` is a string so
 * decimals stay exact. `maxLength` caps a PIN; `decimal` adds the dot key.
 */
export function NumericKeypad({
	value,
	onChange,
	onSubmit,
	maxLength = 12,
	decimal = false,
	submitLabel = "Enter",
	className,
}: {
	value: string;
	onChange: (v: string) => void;
	onSubmit?: () => void;
	maxLength?: number;
	decimal?: boolean;
	submitLabel?: string;
	className?: string;
}) {
	const press = (k: string) => {
		if (value.length >= maxLength) return;
		if (k === "." && (!decimal || value.includes("."))) return;
		onChange(k === "." && value === "" ? "0." : value + k);
	};
	const key = "h-16 text-2xl font-semibold tabular-nums";
	return (
		<div className={cn("grid grid-cols-3 gap-2", className)} role="group" aria-label="Numeric keypad">
			{["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((k) => (
				<Button key={k} variant="neutral" className={key} onClick={() => press(k)}>
					{k}
				</Button>
			))}
			{decimal ? (
				<Button variant="neutral" className={key} onClick={() => press(".")} aria-label="Decimal point">
					.
				</Button>
			) : (
				<Button variant="neutral" className={key} onClick={() => onChange("")} aria-label="Clear">
					C
				</Button>
			)}
			<Button variant="neutral" className={key} onClick={() => press("0")}>
				0
			</Button>
			<Button variant="neutral" className={key} onClick={() => onChange(value.slice(0, -1))} aria-label="Backspace">
				<Delete />
			</Button>
			{onSubmit && (
				<Button size="xl" className="col-span-3 mt-1" onClick={onSubmit}>
					{submitLabel}
				</Button>
			)}
		</div>
	);
}

/* ── ProductTile ─────────────────────────────────────────────────────── */

export function ProductTile({ name, price, unit, onClick, hint }: { name: string; price?: string; unit?: string; onClick: () => void; hint?: ReactNode }) {
	const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
	return (
		<button
			type="button"
			onClick={onClick}
			className="group flex h-32 w-full cursor-pointer flex-col justify-between rounded-2xl border border-text-200 bg-surface p-3 text-left shadow-xs transition-[colors,transform,box-shadow] hover:border-brand/60 hover:shadow-md focus-visible:outline-2 focus-visible:outline-brand active:scale-[0.98] motion-reduce:transition-none"
		>
			<span className="flex items-start justify-between gap-2">
				<span aria-hidden className="flex size-9 items-center justify-center rounded-lg bg-brand-subtle text-xs font-bold text-brand-fg transition-colors group-hover:bg-brand group-hover:text-white">{initials}</span>
				{hint}
			</span>
			<span className="space-y-0.5">
				<span className="line-clamp-2 block text-sm font-medium leading-snug text-text-900">{name}</span>
				<span className="block text-lg font-semibold tabular-nums text-brand-fg">
					{price ? formatMoney(price) : <span className="text-sm font-normal text-danger">No price</span>}
					{unit && <span className="text-xs font-normal text-text-500"> /{unit}</span>}
				</span>
			</span>
		</button>
	);
}

/* ── ChangeDue ───────────────────────────────────────────────────────── */

/** The change, very large. Used on the till and mirrored on the customer display. */
export function ChangeDue({ amount, className }: { amount: string; className?: string }) {
	return (
		<div className={cn("rounded-2xl bg-brand-subtle p-6 text-center", className)} role="status">
			<p className="text-sm font-medium uppercase tracking-wide text-text-600">Change due</p>
			<p className="text-6xl font-bold tabular-nums text-brand-fg sm:text-7xl">{formatMoney(amount)}</p>
		</div>
	);
}

/* ── TableTile ───────────────────────────────────────────────────────── */

export const TABLE_STATUS: Record<string, { label: string; cls: string }> = {
	available: { label: "Available", cls: "border-green-300 bg-green-50 text-green-800" },
	occupied: { label: "Occupied", cls: "border-blue-300 bg-blue-50 text-blue-800" },
	reserved: { label: "Reserved", cls: "border-amber-300 bg-amber-50 text-amber-800" },
	dirty: { label: "Dirty", cls: "border-text-300 bg-text-100 text-text-700" },
	blocked: { label: "Blocked", cls: "border-red-300 bg-red-50 text-red-800" },
};

export function TableTile({ code, status, seats, covers, elapsed, onClick, style, className }: { code: string; status: string; seats?: number | string; covers?: number | string; elapsed?: string; onClick?: () => void; style?: React.CSSProperties; className?: string }) {
	const s = TABLE_STATUS[status] ?? TABLE_STATUS.available;
	const Tag = onClick ? "button" : "div";
	return (
		<Tag
			type={onClick ? "button" : undefined}
			onClick={onClick}
			style={style}
			className={cn("flex size-28 flex-col items-center justify-center rounded-2xl border-2 text-center", onClick && "cursor-pointer transition-transform focus-visible:outline-2 focus-visible:outline-brand active:scale-[0.97]", s.cls, className)}
		>
			<span className="text-2xl font-bold">{code}</span>
			<span className="text-xs font-medium">{s.label}</span>
			{status === "occupied" ? (
				<span className="text-xs tabular-nums opacity-80">{[covers && `${covers} covers`, elapsed].filter(Boolean).join(" · ")}</span>
			) : seats ? (
				<span className="text-xs opacity-80">{seats} seats</span>
			) : null}
		</Tag>
	);
}

/* ── TicketCard (KDS) ────────────────────────────────────────────────── */

/** Age colour shifts at 5 and 10 minutes. The minutes are always printed too. */
export const ageTone = (mins: number) => (mins >= 10 ? "border-red-500 bg-red-50 text-red-900" : mins >= 5 ? "border-amber-400 bg-amber-50 text-amber-900" : "border-text-200 bg-surface text-text-900");

export function TicketCard({
	table,
	ticketNo,
	course,
	minutes,
	items,
	action,
	onAction,
	busy,
}: {
	table: string;
	ticketNo: string;
	course?: string;
	minutes: number;
	items: { qty: string; name: string; modifiers?: string[]; notes?: string }[];
	action: string;
	onAction: () => void;
	busy?: boolean;
}) {
	return (
		<li className={cn("rounded-2xl border-2 p-4", ageTone(minutes))}>
			<div className="flex items-start justify-between gap-2">
				<p className="text-[32px] font-bold leading-none">{table}</p>
				<p className="text-right text-xl font-semibold tabular-nums">{minutes} min</p>
			</div>
			<p className="mt-1 text-sm opacity-80">
				#{ticketNo}
				{course ? ` · ${course}` : ""}
			</p>
			<ul className="my-3 space-y-1.5">
				{items.map((i, k) => (
					<li key={k} className="text-[22px] leading-tight">
						<span className="font-bold tabular-nums">{i.qty}×</span> {i.name}
						{i.modifiers?.map((m, j) => (
							<span key={j} className="block pl-8 text-xl opacity-80">
								+ {m}
							</span>
						))}
						{i.notes && <span className="block pl-8 text-xl font-semibold">“{i.notes}”</span>}
					</li>
				))}
			</ul>
			<Button size="xl" className="w-full" disabled={busy} onClick={onAction} rightIcon={<ChevronRight />}>
				{action}
			</Button>
		</li>
	);
}

/* ── SyncStatusPill ──────────────────────────────────────────────────── */

export function SyncStatusPill({ online, syncing, queued, oldestMinutes, urgent }: { online: boolean; syncing: boolean; queued: number; oldestMinutes: number; urgent?: boolean }) {
	const base = "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium";
	if (syncing)
		return (
			<span className={cn(base, "bg-blue-50 text-blue-800")}>
				<Cloud className="size-4" /> Syncing ({queued})
			</span>
		);
	if (!online)
		return (
			<span className={cn(base, urgent ? "bg-red-50 text-red-800" : "bg-amber-50 text-amber-800")}>
				<CloudOff className="size-4" /> Offline ({queued} queued{queued ? `, oldest ${oldestMinutes} min` : ""})
			</span>
		);
	return (
		<span className={cn(base, "bg-green-50 text-green-800")}>
			<Wifi className="size-4" /> Online{queued ? ` · ${queued} to send` : ""}
		</span>
	);
}

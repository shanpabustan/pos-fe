// shared/layout/CommandPalette.tsx — ⌘K / Ctrl+K quick navigation (SKILL.md §3).
// It is built from the same permission-filtered menu as the sidebar, so it can
// never offer a page the user can't open.
"use client";

import { CornerDownLeft, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/shared/lib/cn";
import { Dialog } from "@/shared/ui/Dialog";
import { leaves, type NavSection } from "./navigation";

export function CommandPalette({ open, onClose, sections }: { open: boolean; onClose: () => void; sections: NavSection[] }) {
	const router = useRouter();
	const [q, setQ] = useState("");
	const [index, setIndex] = useState(0);
	const list = useRef<HTMLUListElement>(null);
	const all = useMemo(() => leaves(sections), [sections]);
	const results = useMemo(() => {
		const t = q.trim().toLowerCase();
		return (t ? all.filter((l) => `${l.label} ${l.group ?? ""} ${l.section}`.toLowerCase().includes(t)) : all).slice(0, 30);
	}, [all, q]);

	useEffect(() => {
		if (!open) return;
		// eslint-disable-next-line react-hooks/set-state-in-effect
		setQ("");
		setIndex(0);
	}, [open]);
	useEffect(() => {
		list.current?.querySelector<HTMLElement>(`[data-i="${index}"]`)?.scrollIntoView({ block: "nearest" });
	}, [index]);

	const go = (href: string) => {
		onClose();
		router.push(href);
	};

	return (
		<Dialog open={open} onClose={onClose} size="md" title="Go to…" className="top-[12vh] self-start" hideCloseButton>
			<div className="-mx-1 space-y-3">
				<label className="flex h-11 items-center gap-2 rounded-lg border border-input-border px-3 focus-within:ring-2 focus-within:ring-brand">
					<Search className="size-4 text-text-500" aria-hidden />
					<input
						autoFocus
						role="combobox"
						aria-expanded
						aria-controls="palette-list"
						aria-label="Search pages"
						placeholder="Search pages"
						value={q}
						onChange={(e) => { setQ(e.target.value); setIndex(0); }}
						onKeyDown={(e) => {
							if (e.key === "ArrowDown") { e.preventDefault(); setIndex((i) => Math.min(i + 1, results.length - 1)); }
							else if (e.key === "ArrowUp") { e.preventDefault(); setIndex((i) => Math.max(i - 1, 0)); }
							else if (e.key === "Enter" && results[index]) { e.preventDefault(); go(results[index].href); }
						}}
						className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-text-500"
					/>
					<kbd className="rounded border border-text-200 px-1.5 text-xs text-text-500">Esc</kbd>
				</label>
				<ul id="palette-list" ref={list} role="listbox" className="max-h-80 overflow-y-auto">
					{results.length === 0 && <li className="px-3 py-8 text-center text-sm text-text-500">Nothing matches “{q}”.</li>}
					{results.map((r, i) => (
						<li key={r.href} role="option" aria-selected={i === index} data-i={i}>
							<button type="button" onMouseEnter={() => setIndex(i)} onClick={() => go(r.href)} className={cn("flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm", i === index ? "bg-brand-subtle text-brand-fg" : "text-text-800")}>
								<r.icon className="size-4 shrink-0" aria-hidden />
								<span className="min-w-0 flex-1 truncate font-medium">{r.label}</span>
								<span className="truncate text-xs text-text-500">{r.group ?? r.section}</span>
								{i === index && <CornerDownLeft className="size-3.5 shrink-0" aria-hidden />}
							</button>
						</li>
					))}
				</ul>
			</div>
		</Dialog>
	);
}

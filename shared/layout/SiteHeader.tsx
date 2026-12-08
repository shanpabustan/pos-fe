// shared/layout/SiteHeader.tsx — top bar for public pages (homepage, docs).
// The dashboard uses shared/layout/Header.tsx instead.
// `search` is a slot: only the /components layout fills it, so the component
// search appears on component pages and nowhere else.
//
// `overlay` (homepage): the header floats over the page and is transparent at
// the top, so the hero extends behind it. Once the page scrolls it turns into
// frosted white, so the logo stays readable over whatever passes underneath.
// The page must leave room for it at the top (the header is 56px tall).
"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { cn } from "@/shared/lib/cn";
import { ThemeToggle } from "@/shared/ui/ThemeToggle";

export type SiteHeaderProps = {
	search?: ReactNode;
	/** Links or buttons on the right, before the theme toggle. */
	actions?: ReactNode;
	/** Transparent over the page until scrolled. */
	overlay?: boolean;
};

export default function SiteHeader({ search, actions, overlay = false }: SiteHeaderProps) {
	const [scrolled, setScrolled] = useState(false);

	useEffect(() => {
		if (!overlay) return;
		const update = () => setScrolled(window.scrollY > 8);
		update();
		window.addEventListener("scroll", update, { passive: true });
		return () => window.removeEventListener("scroll", update);
	}, [overlay]);

	const solid = !overlay || scrolled;

	return (
		<header
			className={cn(
				"top-0 z-40 border-b transition-[background-color,border-color,backdrop-filter] duration-200",
				overlay ? "fixed inset-x-0" : "sticky",
				solid ? "border-text-200/70 bg-surface/80 backdrop-blur-md" : "border-transparent bg-transparent",
			)}
		>
			{/* With search: one 64px row from md up; on phones search drops to a second row. */}
			<div className="mx-auto flex min-h-14 max-w-[1800px] flex-wrap items-center gap-x-6 gap-y-3 px-4 py-2.5 sm:px-6 md:h-14 md:flex-nowrap md:py-0">
				<Link
					href="/"
					className="flex shrink-0 items-center gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand"
				>
					<span className="relative size-9 overflow-hidden rounded-lg">
						<Image src="/Bakawan_Logo.png" alt="Bakawan Logo" fill className="object-contain" priority sizes="36px" />
					</span>
					<span className={cn("hidden flex-col", search ? "lg:flex" : "sm:flex")}>
						<span className="text-sm font-bold leading-tight text-text-900">Bakawan Data Analytics</span>
						{/* text-500, not 400: 400 is ~2.5:1 on white, too faint without a header background. */}
						<span className="text-[10px] font-semibold uppercase tracking-widest text-text-500">
							Frontend Template v1.0
						</span>
					</span>
				</Link>

				{search && <div className="order-last w-full md:order-none md:ml-auto md:w-56 lg:w-64">{search}</div>}
				<div className={cn("flex items-center gap-1.5", search ? "ml-auto md:ml-0" : "ml-auto")}>
					{actions}
					<ThemeToggle className="text-text-700" />
				</div>
			</div>
		</header>
	);
}

// shared/ui/SimplePager.tsx — Previous / Next for lists that only know
// `has_more`. The API gives no total count, so there is no "page 3 of 47".
"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "./Button";

export function SimplePager({
	page,
	hasMore,
	onPageChange,
	count,
	loading,
}: {
	page: number;
	hasMore: boolean;
	onPageChange: (page: number) => void;
	/** Rows on this page. */
	count: number;
	loading?: boolean;
}) {
	if (page === 1 && !hasMore) return count > 0 ? <p className="text-sm text-text-500">{count} {count === 1 ? "row" : "rows"}</p> : null;
	return (
		<nav aria-label="Pagination" className="flex items-center justify-between gap-3">
			<p className="text-sm text-text-500">
				Page {page} · {count} rows
			</p>
			<div className="flex gap-2">
				<Button variant="neutral" size="sm" leftIcon={<ChevronLeft />} disabled={page <= 1 || loading} onClick={() => onPageChange(page - 1)}>
					Previous
				</Button>
				<Button variant="neutral" size="sm" rightIcon={<ChevronRight />} disabled={!hasMore || loading} onClick={() => onPageChange(page + 1)}>
					Next
				</Button>
			</div>
		</nav>
	);
}

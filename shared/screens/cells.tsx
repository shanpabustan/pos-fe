// shared/screens/cells.tsx — renders a value by its column kind.
import { Check, Minus } from "lucide-react";
import type { ReactNode } from "react";
import { formatDate, formatDateTime } from "@/shared/lib/format";
import { formatMoney, formatQty } from "@/shared/lib/money";
import { StatusBadge } from "@/shared/ui/StatusBadge";
import { Badge } from "@/shared/ui/Badge";
import type { ColKind, Column, Row } from "./types";

export function Dash() {
	return <span className="text-text-400">–</span>;
}

export function renderValue(kind: ColKind | undefined, v: unknown, row?: Row): ReactNode {
	if (v === null || v === undefined || v === "") return <Dash />;
	switch (kind) {
		case "money":
			return <span className="tabular-nums">{formatMoney(v as string)}</span>;
		case "qty":
			return <span className="tabular-nums">{formatQty(v as string)}</span>;
		case "status":
			return <StatusBadge status={String(v).replace(/_/g, " ")} size="sm" />;
		case "badge":
			return <Badge>{String(v)}</Badge>;
		case "date":
			return formatDate(String(v));
		case "datetime":
			return <span className="whitespace-nowrap">{formatDateTime(String(v), row?.timezone)}</span>;
		case "mono":
			return <span className="font-mono text-xs">{String(v)}</span>;
		case "bool":
			return v ? (
				<Check size={16} className="text-brand-fg" aria-label="Yes" />
			) : (
				<Minus size={16} className="text-text-400" aria-label="No" />
			);
		default:
			return typeof v === "object" ? <span className="font-mono text-xs">{JSON.stringify(v)}</span> : String(v);
	}
}

export function renderCell(col: Column, row: Row): ReactNode {
	return col.render ? col.render(row) : renderValue(col.kind, row[col.key], row);
}

export function csvValue(col: Column, row: Row): string | number | null | undefined {
	if (col.csv) return col.csv(row);
	const v = row[col.key];
	return typeof v === "object" && v !== null ? JSON.stringify(v) : v;
}

// shared/ui/JsonDiff.tsx — old → new view for audit rows. Lists only the keys
// that differ (or all keys when only one side exists).
import { cn } from "@/shared/lib/cn";
import { humanize } from "@/shared/lib/format";

type Json = Record<string, unknown> | null | undefined;
const show = (v: unknown) => (v === undefined ? "–" : typeof v === "object" ? JSON.stringify(v) : String(v));

export function JsonDiff({ before, after }: { before: Json; after: Json }) {
	const keys = Array.from(new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})]));
	const rows = keys.filter((k) => show(before?.[k]) !== show(after?.[k]));
	if (rows.length === 0) return <p className="text-sm text-text-500">No field changes recorded.</p>;
	return (
		<table className="w-full text-sm">
			<thead>
				<tr className="text-left text-text-500">
					<th className="py-2 pr-3 font-medium">Field</th>
					<th className="py-2 pr-3 font-medium">Old</th>
					<th className="py-2 font-medium">New</th>
				</tr>
			</thead>
			<tbody>
				{rows.map((k) => (
					<tr key={k} className="border-t border-text-100 align-top">
						<td className="py-2 pr-3 font-medium text-text-700">{humanize(k)}</td>
						<td className={cn("py-2 pr-3 break-all", before?.[k] !== undefined && "text-danger line-through decoration-danger/40")}>{show(before?.[k])}</td>
						<td className={cn("py-2 break-all", after?.[k] !== undefined && "font-medium text-brand-fg")}>{show(after?.[k])}</td>
					</tr>
				))}
			</tbody>
		</table>
	);
}

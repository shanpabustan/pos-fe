// shared/ui/ConflictDialog.tsx — 409 VERSION_CONFLICT: someone else changed
// this record. Shows what differs and lets the user reload their form with the
// latest values. It never retries a PATCH with a bumped version on its own:
// that would silently overwrite the other person's change. §2.4.
"use client";

import { humanize } from "@/shared/lib/format";
import { Button } from "./Button";
import { Dialog } from "./Dialog";

const show = (v: unknown) => (v === null || v === undefined || v === "" ? "–" : typeof v === "object" ? JSON.stringify(v) : String(v));

export function ConflictDialog({
	open,
	mine,
	latest,
	loaded,
	onReload,
	onClose,
}: {
	open: boolean;
	/** What the user was trying to save. */
	mine: Record<string, unknown>;
	/** The record as it is on the server now (null while loading). */
	latest: Record<string, unknown> | null;
	/** The record as the user first opened it. */
	loaded: Record<string, unknown>;
	onReload: () => void;
	onClose: () => void;
}) {
	const keys = Object.keys(mine).filter((k) => k !== "version");
	return (
		<Dialog
			open={open}
			onClose={onClose}
			size="lg"
			title="Someone else changed this record"
			description="Your changes were not saved. Review what changed, then reload to re-apply your edits on top of the latest version."
			footer={
				<>
					<Button variant="neutral" onClick={onClose}>
						Keep editing
					</Button>
					<Button onClick={onReload} disabled={!latest}>
						Reload latest
					</Button>
				</>
			}
		>
			{!latest ? (
				<p className="py-6 text-center text-sm text-text-500">Loading the latest version…</p>
			) : (
				<table className="w-full text-sm">
					<thead>
						<tr className="text-left text-text-500">
							<th className="py-2 pr-3 font-medium">Field</th>
							<th className="py-2 pr-3 font-medium">You opened</th>
							<th className="py-2 pr-3 font-medium">Now on server</th>
							<th className="py-2 font-medium">Your edit</th>
						</tr>
					</thead>
					<tbody>
						{keys.map((k) => {
							const changedByOther = show(loaded[k]) !== show(latest[k]);
							return (
								<tr key={k} className="border-t border-text-100 align-top">
									<td className="py-2 pr-3 font-medium text-text-700">{humanize(k)}</td>
									<td className="py-2 pr-3 text-text-500">{show(loaded[k])}</td>
									<td className={changedByOther ? "py-2 pr-3 font-semibold text-danger" : "py-2 pr-3 text-text-500"}>
										{show(latest[k])}
									</td>
									<td className="py-2 text-text-900">{show(mine[k])}</td>
								</tr>
							);
						})}
					</tbody>
				</table>
			)}
		</Dialog>
	);
}

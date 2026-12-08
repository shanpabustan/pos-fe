// shared/ui/SecretRevealModal.tsx — shows a secret exactly once (webhook secret,
// gift card number). Not dismissable by Escape or backdrop: the user must
// confirm they saved it. Frontend-Build.md §5.2.
"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { Button } from "./Button";
import { Callout } from "./Callout";
import { Dialog } from "./Dialog";

export function SecretRevealModal({
	open,
	title,
	label,
	value,
	note,
	onDone,
}: {
	open: boolean;
	title: string;
	label: string;
	value: string;
	note?: string;
	onDone: () => void;
}) {
	const [copied, setCopied] = useState(false);
	return (
		<Dialog
			open={open}
			size="md"
			title={title}
			hideCloseButton
			footer={
				<Button onClick={onDone}>
					I&apos;ve saved it
				</Button>
			}
		>
			<div className="space-y-4">
				<Callout tone="warning">{note ?? "This is the only time it is shown. Copy it now and keep it somewhere safe."}</Callout>
				<div>
					<p className="mb-1.5 text-sm font-medium text-text-900">{label}</p>
					<div className="flex items-center gap-2 rounded-lg border border-text-200 bg-text-50 p-3">
						<code className="min-w-0 flex-1 break-all text-base font-semibold tracking-wide text-text-900">{value}</code>
						<Button
							variant="secondary"
							size="sm"
							leftIcon={copied ? <Check /> : <Copy />}
							onClick={async () => {
								await navigator.clipboard.writeText(value);
								setCopied(true);
								setTimeout(() => setCopied(false), 2000);
							}}
						>
							{copied ? "Copied" : "Copy"}
						</Button>
					</div>
				</div>
			</div>
		</Dialog>
	);
}

"use client";

import { CheckCircle2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { describeError } from "@/shared/api/client";
import { reserveReceiptBlock, syncCatalog } from "@/shared/pos/sync";
import { setMeta } from "@/shared/offline/store";
import type { Device } from "@/shared/pos/store";
import { Button } from "@/shared/ui/Button";
import { Callout } from "@/shared/ui/Callout";

/** Downloads the catalog, prices, availability and staff roster into the local store, once per device. */
export function InitialSync({ device, onDone }: { device: Device; onDone: () => void }) {
	const [steps, setSteps] = useState<string[]>([]);
	const [error, setError] = useState<string>();
	const [attempt, setAttempt] = useState(0);
	const started = useRef(-1);

	useEffect(() => {
		if (started.current === attempt) return;
		started.current = attempt;
		(async () => {
			try {
				await syncCatalog(device.locationId, (s) => setSteps((all) => (all[all.length - 1]?.split(" (")[0] === s.split(" (")[0] ? [...all.slice(0, -1), s] : [...all, s])));
				await reserveReceiptBlock(device.terminalId).catch(() => undefined); // offline receipt numbers
				await setMeta("lastCatalogSync", new Date().toISOString());
				onDone();
			} catch (e) {
				setError(describeError(e));
			}
		})();
	}, [attempt, device, onDone]);

	return (
		<main className="flex min-h-dvh items-center justify-center bg-canvas p-4">
			<div className="w-full max-w-md space-y-4 rounded-2xl border border-text-200 bg-surface p-6 sm:p-8">
				<h1 className="text-xl font-semibold text-text-900">Getting this till ready</h1>
				<p className="text-sm text-text-500">Downloading products, prices and staff so it keeps working offline.</p>
				{error && <Callout tone="danger">{error}</Callout>}
				<ul className="space-y-1.5 rounded-lg bg-text-50 p-3 text-sm" aria-live="polite">
					{steps.map((s, i) => (
						<li key={s} className="flex items-center gap-2 text-text-700">
							<CheckCircle2 className={`size-4 ${!error && i === steps.length - 1 ? "animate-pulse text-text-400" : "text-brand-fg"}`} />
							{s}
						</li>
					))}
				</ul>
				{error && (
					<Button size="lg" className="w-full" onClick={() => { setError(undefined); setSteps([]); setAttempt((a) => a + 1); }}>
						Try again
					</Button>
				)}
			</div>
		</main>
	);
}

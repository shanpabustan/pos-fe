// shared/screens/PairingCodeDialog.tsx — "Pair device": creates a one-time
// pairing code for a terminal and shows it large, with a 15-minute countdown
// and a QR of the same code for the POS to scan (Frontend-Build.md §5.2, §11.2).
// Used by Back Office → Terminals and by the Platform Console.
"use client";

import { Check, Copy } from "lucide-react";
import QRCode from "qrcode";
import { useEffect, useRef, useState } from "react";
import { api, describeError } from "@/shared/api/client";
import { uuidv7 } from "@/shared/lib/uuid";
import { Button } from "@/shared/ui/Button";
import { Callout } from "@/shared/ui/Callout";
import { Dialog } from "@/shared/ui/Dialog";

type Code = { code: string; expires_at: string };

export function PairingCodeDialog({ pairPath, label, onClose, onCreated }: { pairPath: string; label: string; onClose: () => void; onCreated?: () => void }) {
	const [code, setCode] = useState<Code>();
	const [error, setError] = useState<string>();
	const [qr, setQr] = useState<string>();
	const [left, setLeft] = useState(0);
	const [copied, setCopied] = useState(false);
	const key = useRef(uuidv7());
	const started = useRef(false);

	useEffect(() => {
		if (started.current) return;
		started.current = true;
		api<Code>(pairPath, { method: "POST", idempotencyKey: key.current })
			.then((r) => {
				setCode(r.data);
				onCreated?.();
			})
			.catch((e) => setError(describeError(e)));
	}, [pairPath, onCreated]);

	useEffect(() => {
		if (!code) return;
		void QRCode.toDataURL(code.code, { width: 220, margin: 1 }).then(setQr);
		const tick = () => setLeft(Math.max(0, Math.floor((new Date(code.expires_at).getTime() - Date.now()) / 1000)));
		tick();
		const t = setInterval(tick, 1000);
		return () => clearInterval(t);
	}, [code]);

	const expired = !!code && left === 0;
	return (
		<Dialog open onClose={onClose} size="sm" title="Pair device" description={label} footer={<Button variant="neutral" onClick={onClose}>Done</Button>}>
			{error ? (
				<Callout tone="danger">{error}</Callout>
			) : !code ? (
				<p className="py-8 text-center text-sm text-text-500">Creating a code…</p>
			) : (
				<div className="space-y-4 text-center">
					<p className={`text-5xl font-bold tracking-[0.25em] tabular-nums ${expired ? "text-text-300 line-through" : "text-text-900"}`} aria-label={`Pairing code ${code.code.split("").join(" ")}`}>
						{code.code}
					</p>
					<p className={`text-sm font-medium tabular-nums ${expired ? "text-danger" : left < 120 ? "text-amber-700" : "text-text-500"}`} role="timer">
						{expired ? "Expired. Close this and make a new code." : `Expires in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`}
					</p>
					{qr && !expired && (
						// eslint-disable-next-line @next/next/no-img-element
						<img src={qr} alt={`QR code for ${code.code}`} width={220} height={220} className="mx-auto rounded-lg border border-text-200" />
					)}
					<Button variant="secondary" leftIcon={copied ? <Check /> : <Copy />} disabled={expired} onClick={async () => { await navigator.clipboard.writeText(code.code); setCopied(true); setTimeout(() => setCopied(false), 2000); }}>
						{copied ? "Copied" : "Copy code"}
					</Button>
					<p className="text-xs text-text-500">The code works once. Pairing a new device replaces the terminal&apos;s old one.</p>
				</div>
			)}
		</Dialog>
	);
}

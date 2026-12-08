// app/api/public/health/route.ts — the POS heartbeat. Answers 200 when the Go
// API's /api/v1/health/ready does, 503 otherwise, within 4 s. Open on purpose: it
// carries no data, and the till must be able to ask while its session is stale.
import { NextResponse } from "next/server";

export async function GET() {
	const base = process.env.API_BASE_URL?.replace(/\/$/, "");
	if (!base) return NextResponse.json({ ok: false }, { status: 503 });
	try {
		const prefix = process.env.API_PREFIX ?? "/api/v1";
		const r = await fetch(`${base}${prefix}/health/ready`, { cache: "no-store", signal: AbortSignal.timeout(4000) });
		return NextResponse.json({ ok: r.ok }, { status: r.ok ? 200 : 503 });
	} catch {
		return NextResponse.json({ ok: false }, { status: 503 });
	}
}

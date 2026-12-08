// app/api/platform-auth/login/route.ts — POST /platform/auth/login.
// Platform tokens: 15 min access, 12 h refresh, kept in the console's own cookies.
import { NextResponse, type NextRequest } from "next/server";
import { COOKIES, callApi, readSession, unreachable, writeCookie } from "@/services/api/upstream";

export async function POST(req: NextRequest) {
	try {
		const upstream = await callApi("/platform/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: await req.text() });
		const env = await upstream.json();
		if (!upstream.ok) return NextResponse.json(env, { status: upstream.status });
		const payload = env.response ?? {};
		const t = readSession(payload.session ?? payload);
		const res = NextResponse.json({ ...env, response: { admin: payload.admin ?? payload.user ?? payload.profile } });
		if (t.access) writeCookie(res, COOKIES.platformAccess, t.access, 60 * 60 * 12);
		if (t.refresh) writeCookie(res, COOKIES.platformRefresh, t.refresh, 60 * 60 * 12);
		return res;
	} catch {
		return unreachable();
	}
}

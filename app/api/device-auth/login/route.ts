// app/api/device-auth/login/route.ts — POST /devices/login (X-Device-Key).
// Cashier sign-in by {employee_code, pin} or {email, password}.
//   default          the tenant token pair goes into the session cookies
//   ?mode=override   supervisor override: the token is returned to the page for
//                    that single action only, and no cookie is touched
import { NextResponse, type NextRequest } from "next/server";
import {
	COOKIES,
	callApi,
	clearSession,
	errorEnvelope,
	forwardHeaders,
	pickToken,
	readCookie,
	readSession,
	unreachable,
	writeSession,
} from "@/services/api/upstream";

export async function POST(req: NextRequest) {
	const device = readCookie(req, COOKIES.device);
	if (!device) return errorEnvelope(401, "DEVICE_NOT_PAIRED", "This device is not paired. Pair it again with a new code.");
	try {
		const h = forwardHeaders(req);
		h.set("x-device-key", device);
		const upstream = await callApi("/devices/login", { method: "POST", headers: h, body: await req.text() });
		const env = await upstream.json();
		if (!upstream.ok) return NextResponse.json(env, { status: upstream.status });
		const payload = env.response ?? {};
		const tokens = readSession(payload.session ?? payload);
		const membershipId = payload.membership_id ?? payload.user?.membership_id;

		if (req.nextUrl.searchParams.get("mode") === "override") {
			return NextResponse.json({ ...env, response: { user: payload.user, membership_id: membershipId, token: tokens.access ?? pickToken(payload.access_token) } });
		}
		const res = NextResponse.json({ ...env, response: { user: payload.user, membership_id: membershipId } });
		clearSession(res);
		writeSession(res, tokens);
		return res;
	} catch {
		return unreachable();
	}
}

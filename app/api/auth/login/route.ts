// app/api/auth/login/route.ts — POST /auth/login on the Go API.
// On success the tokens go into encrypted httpOnly cookies; the browser only
// gets the user and the memberships (for the tenant picker).
import { NextResponse, type NextRequest } from "next/server";
import {
	COOKIES,
	callApi,
	clearSession,
	pickToken,
	readSession,
	unreachable,
	writeCookie,
	writeSession,
} from "@/services/api/upstream";

export async function POST(req: NextRequest) {
	try {
		const upstream = await callApi("/auth/login", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: await req.text(),
		});
		const envelope = await upstream.json();
		if (!upstream.ok) return NextResponse.json(envelope, { status: upstream.status });

		const payload = envelope.response ?? {};
		const { session, user_token, ...safe } = payload;
		const res = NextResponse.json({ ...envelope, response: { ...safe, has_session: !!session } });
		clearSession(res);

		const userToken = pickToken(user_token);
		if (userToken) writeCookie(res, COOKIES.user, userToken);
		const tokens = readSession(session);
		if (tokens.access) writeSession(res, tokens);
		// No tenant chosen yet: the user token authorises the tenant picker calls.
		else if (userToken) writeCookie(res, COOKIES.access, userToken);
		return res;
	} catch {
		return unreachable();
	}
}

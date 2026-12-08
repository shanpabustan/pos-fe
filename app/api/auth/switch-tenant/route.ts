// app/api/auth/switch-tenant/route.ts — POST /auth/switch-tenant with the user token.
import { NextResponse, type NextRequest } from "next/server";
import {
	COOKIES,
	callApi,
	errorEnvelope,
	forwardHeaders,
	readCookie,
	readSession,
	unreachable,
	writeSession,
} from "@/services/api/upstream";

export async function POST(req: NextRequest) {
	const token = readCookie(req, COOKIES.user) ?? readCookie(req, COOKIES.access);
	if (!token) return errorEnvelope(401, "UNAUTHENTICATED", "Session expired. Please sign in again.");
	try {
		const upstream = await callApi("/auth/switch-tenant", {
			method: "POST",
			headers: forwardHeaders(req, token),
			body: await req.text(),
		});
		const envelope = await upstream.json();
		if (!upstream.ok) return NextResponse.json(envelope, { status: upstream.status });
		const res = NextResponse.json({ ...envelope, response: { ok: true } });
		writeSession(res, readSession(envelope.response?.session ?? envelope.response));
		return res;
	} catch {
		return unreachable();
	}
}

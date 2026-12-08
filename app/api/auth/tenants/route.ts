// app/api/auth/tenants/route.ts — GET /auth/tenants with the user token
// (tenant picker and "Switch organisation").
import { NextResponse, type NextRequest } from "next/server";
import { COOKIES, callApi, errorEnvelope, forwardHeaders, readCookie, unreachable } from "@/services/api/upstream";

export async function GET(req: NextRequest) {
	const token = readCookie(req, COOKIES.user) ?? readCookie(req, COOKIES.access);
	if (!token) return errorEnvelope(401, "UNAUTHENTICATED", "Session expired. Please sign in again.");
	try {
		const upstream = await callApi("/auth/tenants", { headers: forwardHeaders(req, token) });
		return NextResponse.json(await upstream.json(), { status: upstream.status });
	} catch {
		return unreachable();
	}
}

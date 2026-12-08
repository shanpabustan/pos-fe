// app/api/auth/support-handoff/route.ts — receives a support-session tenant
// token (from the console, through the hand-off page) and starts a Back Office
// session with it. The token is never in a URL. It has no refresh token and
// expires at the session's expires_at, or when the admin ends the session.
import { NextResponse, type NextRequest } from "next/server";
import { COOKIES, clearSession, writeCookie } from "@/services/api/upstream";

export async function POST(req: NextRequest) {
	const { access_token, minutes } = (await req.json().catch(() => ({}))) as { access_token?: string; minutes?: number };
	if (!access_token || typeof access_token !== "string") return NextResponse.json({ message: "Missing token." }, { status: 400 });
	const res = NextResponse.json({ ret_code: "200", message: "success", response: { ok: true } });
	clearSession(res);
	writeCookie(res, COOKIES.access, access_token, Math.min(60 * 60 * 8, Math.max(60, (minutes ?? 60) * 60)));
	return res;
}

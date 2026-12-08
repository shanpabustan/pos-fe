// app/api/auth/logout/route.ts — clears the session cookies.
import { NextResponse } from "next/server";
import { clearSession } from "@/services/api/upstream";

export async function POST() {
	const res = NextResponse.json({ ret_code: "200", message: "success", response: null });
	clearSession(res);
	return res;
}

import { NextResponse } from "next/server";
import { COOKIES } from "@/services/api/upstream";

export async function POST() {
	const res = NextResponse.json({ ret_code: "200", message: "success", response: null });
	res.cookies.delete(COOKIES.platformAccess);
	res.cookies.delete(COOKIES.platformRefresh);
	return res;
}

// app/api/private/[...path]/route.ts — authenticated pass-through to the Go API
// for the tenant session (Back Office, and the POS once a cashier has signed in).
import type { NextRequest } from "next/server";
import { proxyRequest } from "@/services/api/proxyCore";

async function handle(req: NextRequest, ctx: RouteContext<"/api/private/[...path]">) {
	return proxyRequest(req, (await ctx.params).path, "tenant");
}
export { handle as GET, handle as POST, handle as PUT, handle as PATCH, handle as DELETE };

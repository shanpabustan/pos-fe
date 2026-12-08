// app/api/platform/[...path]/route.ts — /platform/* on the Go API for the
// Platform Console. Uses the console's own cookies; tenant tokens never work here.
import type { NextRequest } from "next/server";
import { proxyRequest } from "@/services/api/proxyCore";

async function handle(req: NextRequest, ctx: RouteContext<"/api/platform/[...path]">) {
	return proxyRequest(req, (await ctx.params).path, "platform");
}
export { handle as GET, handle as POST, handle as PUT, handle as PATCH, handle as DELETE };

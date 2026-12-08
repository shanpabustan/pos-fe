// app/api/device/[...path]/route.ts — /devices/* on the Go API (me, roster,
// sync), authenticated by the paired device's key, which lives in an httpOnly
// cookie. No cashier login is needed, so the till can sync while signed out.
import type { NextRequest } from "next/server";
import { proxyRequest } from "@/services/api/proxyCore";

async function handle(req: NextRequest, ctx: RouteContext<"/api/device/[...path]">) {
	return proxyRequest(req, (await ctx.params).path, "device");
}
export { handle as GET, handle as POST };

// app/api/device-auth/pair/route.ts — POST /devices/pair {code, device_name, app_version, fingerprint}.
// The device_key is returned by the API once; it goes straight into an
// encrypted httpOnly cookie and is never sent to the page.
import { NextResponse, type NextRequest } from "next/server";
import { callApi, unreachable, writeDeviceKey } from "@/services/api/upstream";

export async function POST(req: NextRequest) {
	try {
		const upstream = await callApi("/devices/pair", { method: "POST", headers: { "content-type": "application/json" }, body: await req.text() });
		const env = await upstream.json();
		if (!upstream.ok) return NextResponse.json(env, { status: upstream.status });
		const { device_key, ...safe } = env.response ?? {};
		const res = NextResponse.json({ ...env, response: safe });
		if (device_key) writeDeviceKey(res, String(device_key));
		return res;
	} catch {
		return unreachable();
	}
}

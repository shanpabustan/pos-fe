// services/api/proxyCore.ts — the shared pass-through behind the three API
// entry points. Each one only differs in which credential it attaches:
//   tenant   /api/private/*   access token cookie (+ silent refresh)
//   device   /api/device/*    X-Device-Key cookie (POS, no login needed)
//   platform /api/platform/*  platform token cookie (+ silent refresh), console only
// A supervisor override sends X-Override-Token: that bearer is used instead of
// the cookie for that one request, and is never stored or refreshed.
import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import {
	COOKIES,
	callApi,
	clearSession,
	errorEnvelope,
	forwardHeaders,
	readCookie,
	readSession,
	unreachable,
	writeCookie,
	writeSession,
	type UpstreamSession,
} from "./upstream";

export type Scope = "tenant" | "device" | "platform";

const inflight = new Map<string, Promise<UpstreamSession | null>>();

function refreshTokens(refreshPath: string, refresh: string) {
	let p = inflight.get(refresh);
	if (!p) {
		p = (async () => {
			try {
				const r = await callApi(refreshPath, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ refresh_token: refresh }) });
				if (!r.ok) return null;
				const env = await r.json();
				const s = readSession(env.response?.session ?? env.response);
				return s.access ? s : null;
			} catch {
				return null;
			}
		})().finally(() => {
			setTimeout(() => inflight.delete(refresh), 5000);
		});
		inflight.set(refresh, p);
	}
	return p;
}

export async function proxyRequest(req: NextRequest, path: string[], scope: Scope) {
	const names =
		scope === "platform"
			? { access: COOKIES.platformAccess, refresh: COOKIES.platformRefresh, refreshPath: "/platform/auth/refresh" }
			: { access: COOKIES.access, refresh: COOKIES.refresh, refreshPath: "/auth/refresh" };
	const override = req.headers.get("x-override-token") ?? undefined;
	const device = scope === "device" ? readCookie(req, COOKIES.device) : undefined;
	let access = override ?? (scope === "device" ? undefined : readCookie(req, names.access));

	if (scope === "device" && !device) return errorEnvelope(401, "DEVICE_NOT_PAIRED", "This device is not paired. Pair it again with a new code.");
	if (scope !== "device" && !access) return errorEnvelope(401, "UNAUTHENTICATED", "Session expired. Please sign in again.");

	// The Go API's own path: /devices/* on the device route, /platform/* on the platform route.
	const prefix = scope === "device" ? "/devices" : scope === "platform" ? "/platform" : "";
	const target = `${prefix}/${path.map(encodeURIComponent).join("/")}${req.nextUrl.search}`;
	const body = ["GET", "HEAD"].includes(req.method) ? undefined : await req.arrayBuffer();
	const send = (token?: string) => {
		const h = forwardHeaders(req, token);
		if (device) h.set("x-device-key", device);
		return callApi(target, { method: req.method, headers: h, body });
	};

	try {
		let upstream = await send(access);
		let renewed: UpstreamSession | null = null;

		if (upstream.status === 401 && scope !== "device" && !override) {
			const refresh = readCookie(req, names.refresh);
			renewed = refresh ? await refreshTokens(names.refreshPath, refresh) : null;
			if (!renewed?.access) {
				const res = errorEnvelope(401, "UNAUTHENTICATED", "Session expired. Please sign in again.");
				if (scope === "platform") {
					res.cookies.delete(COOKIES.platformAccess);
					res.cookies.delete(COOKIES.platformRefresh);
				} else clearSession(res);
				return res;
			}
			access = renewed.access;
			upstream = await send(access);
		}

		const replayed = upstream.headers.get("idempotent-replayed");
		const res = new NextResponse(upstream.body, {
			status: upstream.status,
			headers: { "content-type": upstream.headers.get("content-type") ?? "application/json", ...(replayed ? { "idempotent-replayed": replayed } : {}) },
		});
		if (renewed) {
			if (scope === "platform") {
				if (renewed.access) writeCookie(res, COOKIES.platformAccess, renewed.access, 60 * 60 * 12);
				if (renewed.refresh) writeCookie(res, COOKIES.platformRefresh, renewed.refresh, 60 * 60 * 12);
			} else writeSession(res, renewed);
		}
		return res;
	} catch {
		return unreachable();
	}
}

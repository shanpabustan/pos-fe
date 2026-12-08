// services/api/upstream.ts — server-only helpers for talking to the Go API
// (POS/MMS). The browser never sees these tokens: they live in encrypted
// httpOnly cookies and are attached here.
import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { decryptData, encryptData } from "../helper/encryption";

export const COOKIES = {
	access: "auth_token", // access token (or the user token before a tenant is chosen)
	refresh: "refresh_token",
	user: "user_token", // kept so "Switch organisation" works after login
	device: "device_key", // POS device key from /devices/pair (long-lived)
	platformAccess: "platform_token", // Platform Console session, never shared with the Back Office
	platformRefresh: "platform_refresh",
} as const;

const YEAR = 60 * 60 * 24 * 365;

const WEEK = 60 * 60 * 24 * 7;

export function apiRoot() {
	const base = process.env.API_BASE_URL;
	if (!base) throw new Error("Environment variable API_BASE_URL is missing.");
	return `${base.replace(/\/$/, "")}${process.env.API_PREFIX ?? "/api/v1"}`;
}

/** Accepts `"abc"` or `{ token, expires_at }`. */
export function pickToken(value: unknown): string | undefined {
	if (typeof value === "string") return value;
	if (value && typeof value === "object" && "token" in value) return String((value as { token: unknown }).token);
	return undefined;
}

export type UpstreamSession = { access?: string; refresh?: string };

/** Reads an access/refresh pair out of whatever shape the API returns. */
export function readSession(session: unknown): UpstreamSession {
	const s = (session ?? {}) as Record<string, unknown>;
	return {
		access: pickToken(s.access_token ?? s.access),
		refresh: pickToken(s.refresh_token ?? s.refresh),
	};
}

export function readCookie(req: NextRequest, name: string): string | undefined {
	const raw = req.cookies.get(name)?.value;
	if (!raw) return undefined;
	const value = decryptData(raw);
	// A cookie that exists but can't be read usually means ENCRYPTION_KEY changed since it was set.
	if (value === null) console.warn(`[auth] cookie "${name}" could not be decrypted (did ENCRYPTION_KEY change?). Sign in or pair again.`);
	return value ?? undefined;
}

export function writeCookie(res: NextResponse, name: string, value: string, maxAge = WEEK) {
	res.cookies.set(name, encryptData(value), {
		httpOnly: true,
		sameSite: "lax",
		secure: process.env.NODE_ENV === "production",
		path: "/",
		maxAge,
	});
}

export function writeSession(res: NextResponse, session: UpstreamSession) {
	if (session.access) writeCookie(res, COOKIES.access, session.access);
	if (session.refresh) writeCookie(res, COOKIES.refresh, session.refresh);
}

/** Tenant session only: the device key and the console session are separate. */
export function clearSession(res: NextResponse) {
	for (const name of [COOKIES.access, COOKIES.refresh, COOKIES.user]) res.cookies.delete(name);
}

export const writeDeviceKey = (res: NextResponse, key: string) => writeCookie(res, COOKIES.device, key, YEAR);

/** Request headers the browser may set that we pass on to the API. */
const FORWARDED = ["idempotency-key", "x-terminal-id", "content-type", "accept-language", "user-agent"];

export function forwardHeaders(req: NextRequest, token?: string): Headers {
	const h = new Headers();
	for (const name of FORWARDED) {
		const v = req.headers.get(name);
		if (v) h.set(name, v);
	}
	if (token) h.set("authorization", `Bearer ${token}`);
	return h;
}

export async function callApi(path: string, init: RequestInit): Promise<Response> {
	return fetch(`${apiRoot()}${path}`, { ...init, cache: "no-store" });
}

/** The Go API's own envelope, for errors we raise ourselves. */
export function errorEnvelope(status: number, code: string, message: string) {
	return NextResponse.json(
		{
			response_time: new Date().toISOString(),
			request_id: "",
			ret_code: String(status),
			message,
			response: null,
			error: { code, fields: [] },
		},
		{ status },
	);
}

export const unreachable = () => errorEnvelope(503, "SERVICE_UNAVAILABLE", "Unable to reach the server. Please try again.");

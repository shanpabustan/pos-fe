// shared/api/client.ts — the one place the browser talks to the Go API.
// Requests go to our own /api/private/* proxy (which attaches the token), and
// every response is unwrapped from the API envelope into data + meta, or
// thrown as a typed ApiError. See Frontend-Build.md §2.
"use client";

export type Meta = { page: number; limit: number; has_more: boolean };
export type FieldError = { field: string; rule?: string; message: string };

type Envelope<T> = {
	request_id?: string;
	ret_code?: string;
	message?: string;
	response?: T;
	meta?: Meta;
	error?: { code?: string; fields?: FieldError[] };
};

export class ApiError extends Error {
	status: number;
	code: string;
	fields: FieldError[];
	requestId?: string;
	constructor(init: { status: number; code: string; message: string; fields?: FieldError[]; requestId?: string }) {
		super(init.message);
		this.name = "ApiError";
		this.status = init.status;
		this.code = init.code;
		this.fields = init.fields ?? [];
		this.requestId = init.requestId;
	}
	/** Field-level errors keyed by field name, for forms. */
	fieldMap(): Record<string, string> {
		return Object.fromEntries(this.fields.map((f) => [f.field, f.message]));
	}
}

export const isApiError = (e: unknown): e is ApiError => e instanceof ApiError;

export type ApiResult<T> = { data: T; meta?: Meta; replayed: boolean; requestId?: string };

export type RequestOptions = {
	method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
	query?: Record<string, string | number | boolean | undefined | null>;
	body?: unknown;
	formData?: FormData;
	/** Required on every create/post action. Generate when the user opens the action; reuse on retry. */
	idempotencyKey?: string;
	/** Overrides the globally registered POS/KDS terminal. */
	terminalId?: string;
	signal?: AbortSignal;
	/** Don't redirect to the login page on a 401 (the POS must keep working). */
	noRedirect?: boolean;
	/** Supervisor override: use this tenant token for this one request instead of the session. */
	overrideToken?: string;
};

let redirectOnAuth = true;
/** The POS and KDS handle their own sign-in, so they turn the automatic redirect off. */
export const configureApi = (o: { redirectOnAuth?: boolean }) => {
	if (o.redirectOnAuth !== undefined) redirectOnAuth = o.redirectOnAuth;
};

let globalTerminalId: string | undefined;
/** POS / KDS: every call is attributed to this terminal (X-Terminal-ID). */
export const setApiTerminalId = (id?: string) => {
	globalTerminalId = id;
};

const TIMEOUT_MS = 30_000; // matches the server's REQUEST_TIMEOUT

export function buildQuery(query?: RequestOptions["query"]) {
	if (!query) return "";
	const p = new URLSearchParams();
	for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== null && v !== "") p.set(k, String(v));
	const s = p.toString();
	return s ? `?${s}` : "";
}

async function send<T>(base: string, path: string, opts: RequestOptions): Promise<ApiResult<T>> {
	const headers: Record<string, string> = {};
	const terminal = opts.terminalId ?? globalTerminalId;
	if (terminal) headers["X-Terminal-ID"] = terminal;
	if (opts.idempotencyKey) headers["Idempotency-Key"] = opts.idempotencyKey;
	if (opts.overrideToken) headers["X-Override-Token"] = opts.overrideToken;
	let body: BodyInit | undefined;
	if (opts.formData) body = opts.formData;
	else if (opts.body !== undefined) {
		headers["Content-Type"] = "application/json";
		body = JSON.stringify(opts.body);
	}

	const timeout = new AbortController();
	const timer = setTimeout(() => timeout.abort(), TIMEOUT_MS);
	opts.signal?.addEventListener("abort", () => timeout.abort());

	let res: Response;
	try {
		res = await fetch(`${base}${path}${buildQuery(opts.query)}`, {
			method: opts.method ?? "GET",
			headers,
			body,
			credentials: "include",
			signal: timeout.signal,
		});
	} catch (e) {
		throw new ApiError({
			status: 0,
			code: (e as Error).name === "AbortError" ? "TIMEOUT" : "NETWORK",
			message: (e as Error).name === "AbortError" ? "The request timed out." : "Can't reach the server. Check your connection.",
		});
	} finally {
		clearTimeout(timer);
	}

	let env: Envelope<T> = {};
	try {
		env = (await res.json()) as Envelope<T>;
	} catch {
		/* non-JSON body */
	}

	if (!res.ok) {
		const err = new ApiError({
			status: res.status,
			code: env.error?.code ?? (res.status === 401 ? "UNAUTHENTICATED" : "INTERNAL"),
			message: env.message || `Request failed (${res.status})`,
			fields: env.error?.fields,
			requestId: env.request_id,
		});
		const onLogin = location.pathname.startsWith("/login") || location.pathname.startsWith("/console/login");
		if (err.code === "UNAUTHENTICATED" && redirectOnAuth && !opts.noRedirect && !opts.overrideToken && base !== "/api/device" && typeof window !== "undefined" && !onLogin) {
			const login = base === "/api/platform" ? "/console/login" : "/login";
			location.assign(`${login}?next=${encodeURIComponent(location.pathname + location.search)}`);
		}
		if (err.status === 403 && err.code === "FORBIDDEN" && redirectOnAuth && typeof window !== "undefined") window.dispatchEvent(new Event("access-changed"));
		throw err;
	}

	return {
		data: env.response as T,
		meta: env.meta,
		replayed: res.headers.get("idempotent-replayed") === "true",
		requestId: env.request_id,
	};
}

/**
 * Authenticated call to the Go API, relative to /api/v1. The path picks the
 * credential: /platform/* uses the console session, /devices/* the paired
 * device key, everything else the tenant session.
 */
export const api = <T = unknown>(path: string, opts: RequestOptions = {}) => {
	if (path.startsWith("/platform/")) return send<T>("/api/platform", path.slice("/platform".length), opts);
	if (path.startsWith("/devices/")) return send<T>("/api/device", path.slice("/devices".length), opts);
	return send<T>("/api/private", path, opts);
};

/** Unauthenticated / session endpoints (login, tenant switch, logout). */
export const authApi = <T = unknown>(path: string, opts: RequestOptions = {}) =>
	send<T>("/api/auth", path, { noRedirect: true, ...opts });

/** Message for a toast, with the request id so support can find it in the server log. */
const PLAN_LIMIT = /plan limit|not (included )?in (the|your) plan|outside (the|your) plan|subscription allows/i;
export function describeError(e: unknown): string {
	if (isApiError(e)) {
		// The API refuses actions beyond the plan with a readable reason: add the way forward.
		const hint = e.status === 422 && PLAN_LIMIT.test(e.message) ? " Ask your administrator to upgrade the plan." : "";
		return `${e.message}${hint}${e.requestId ? ` (ref ${e.requestId})` : ""}`;
	}
	return e instanceof Error ? e.message : "Something went wrong.";
}

/** Pairing and cashier sign-in on the POS (/api/device-auth/*). */
export const deviceAuth = <T = unknown>(path: string, opts: RequestOptions = {}) =>
	send<T>("/api/device-auth", path, { noRedirect: true, ...opts });

/** Platform Console sign-in (/api/platform-auth/*). */
export const platformAuth = <T = unknown>(path: string, opts: RequestOptions = {}) =>
	send<T>("/api/platform-auth", path, { noRedirect: true, ...opts });

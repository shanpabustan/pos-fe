// proxy.ts — Next.js 16 renamed the middleware convention to "proxy".
// Scope: API session checks + the sole auth gate for private pages.
// app/(private)/layout.tsx no longer checks auth — PRIVATE_PAGE_PREFIXES
// below is the single source of truth. Keep it in sync with app/(private)/*:
// a route added there without a matching prefix here ships with NO auth
// protection, since there is no fallback check anymore.
//
// matcher (below) is a catch-all excluding Next's static assets, so it does
// NOT need to be kept in sync with PRIVATE_PAGE_PREFIXES — only the prefixes
// list itself needs updating for new private routes.
//
// API access-level convention: app/api/auth/* and app/api/public/* are
// unauthenticated by default; app/api/private/* requires a token. New API
// routes must be placed under the correct prefix — there is no fallback
// allowlist to catch a misplaced route.
//
// Note: Server Functions are POSTed to the route that uses them, so this
// matcher does not cover them. There are no "use server" files today; if any
// are added, they must do their own auth check rather than rely on proxy.
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Private page prefixes — must mirror the folders under app/(private)/.
// Every Back Office section, the POS and the KDS. A route missing here is public.
const PRIVATE_PAGE_PREFIXES = [
  "/dashboard", "/sales", "/catalog", "/pricing", "/inventory", "/purchasing",
  "/customers", "/fnb", "/reports", "/organisation", "/access", "/integrations",
  "/audit", "/settings", "/profile", "/account", "/unauthorized", "/error-handler",
];
// Not listed on purpose: /pos and /kds sign in with the paired device (their own
// screens), /console has its own gate below, and /support/handoff receives a token.

export default function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Platform Console: its own session cookie, never the Back Office's.
  if (pathname.startsWith("/console") && !pathname.startsWith("/console/login")) {
    if (!request.cookies.get("platform_token")) {
      const login = new URL("/console/login", request.url);
      login.searchParams.set("next", pathname + request.nextUrl.search);
      return NextResponse.redirect(login);
    }
    return NextResponse.next();
  }

  const isApi = pathname.startsWith("/api");
  // The device and device-auth routes check the device key themselves; the
  // platform routes check the console cookie.
  if (pathname.startsWith("/api/platform/")) {
    return request.cookies.get("platform_token") ? NextResponse.next() : NextResponse.json(
      { response_time: new Date().toISOString(), request_id: "", ret_code: "401", message: "Session expired. Please sign in again.", response: null, error: { code: "UNAUTHENTICATED", fields: [] } },
      { status: 401 },
    );
  }
  const isPublicApi =
    pathname.startsWith("/api/auth/") ||
    pathname.startsWith("/api/public/") ||
    pathname.startsWith("/api/device/") ||
    pathname.startsWith("/api/device-auth/") ||
    pathname.startsWith("/api/platform-auth/");
  if (isPublicApi) return NextResponse.next();

  const isPrivatePage = PRIVATE_PAGE_PREFIXES.some(
    (path) => pathname === path || pathname.startsWith(path + "/"),
  );
  if (!isApi && !isPrivatePage) return NextResponse.next();

  const token = request.cookies.get("auth_token")?.value;
  if (token) return NextResponse.next();

  if (isApi) {
    // Any /api/* path not under auth/ or public/ lands here and is treated
    // as private. Session-expired envelope that useApi already handles.
    // retCode "104" matches createAuthError in services/api/ApiHelper.ts,
    // so the client shows /unauthorized on its own.
    return NextResponse.json(
      {
        response_time: new Date().toISOString(),
        request_id: "",
        ret_code: "401",
        message: "Session expired. Please sign in again.",
        response: null,
        error: { code: "UNAUTHENTICATED", fields: [] },
      },
      { status: 401 },
    );
  }

  // Signed out: go to the login page and come back afterwards.
  const login = new URL("/login", request.url);
  login.searchParams.set("next", pathname + request.nextUrl.search);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};

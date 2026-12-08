// ApiHelper.ts
import { NextResponse } from "next/server";

// ────────────────────────────────────────────────────────────
// RESPONSE & REQUEST-RESULT SHAPES
// ────────────────────────────────────────────────────────────

// Standard response envelope returned by the backend
export interface BackendApiResponse<T = unknown> {
  response_time: string;
  device: string;
  retCode: string;
  message: string;
  data: T | null;
}

// ────────────────────────────────────────────────────────────
// ERROR HANDLING
// ────────────────────────────────────────────────────────────

// Shape of a structured API error thrown throughout the app.
// statusCode/retCode stay top-level rather than being read off `body`, because
// some errors never reach a backend at all (e.g. a missing/invalid auth
// cookie in getAuthToken) — there's no BackendApiResponse to read them from
// in that case, but handleRouteError still needs both to respond correctly.
export interface ApiError extends Error {
  name: "ApiError";
  statusCode?: number;
  retCode?: string;
  body?: BackendApiResponse; // real backend/gateway envelope, when one exists — mirrored back to the client as-is
}

// Wraps BackendApiResponse with the HTTP status code for server-side use
export interface ApiRequestResult<TRes> {
  data: BackendApiResponse<TRes>;
  status: number;
}

// Base factory — attaches ApiError fields to a plain Error object
function createApiError(
  message: string,
  statusCode = 500,
  retCode?: string,
  body?: BackendApiResponse,
): ApiError {
  return Object.assign(new Error(message), {
    name: "ApiError" as const,
    statusCode,
    retCode,
    body,
  });
}

// Shorthand for session/auth errors (401 + retCode 104)
export const createAuthError = (
  message: string,
  body?: BackendApiResponse,
): ApiError => createApiError(message, 401, "104", body);

// Shorthand for general HTTP request errors
export const createRequestError = (
  message: string,
  statusCode: number,
  retCode?: string,
  body?: BackendApiResponse,
): ApiError => createApiError(message, statusCode, retCode, body);

// Type guard — narrows unknown error to ApiError for safe property access
export const isApiError = (error: unknown): error is ApiError =>
  error instanceof Error && error.name === "ApiError";

// Global route handler error — used in every Next.js route catch block
// Handles ApiError specifically, falls back to 500 for anything unexpected
export function handleRouteError(error: unknown): NextResponse {
  if (isApiError(error)) {
    const response = NextResponse.json(
      error.body ?? { message: error.message, retCode: error.retCode },
      { status: error.statusCode },
    );

    // Centralized: clear auth cookie on terminated/expired token
    if (error.retCode === "104") {
      response.cookies.delete("auth_token");
    }

    return response;
  }

  return NextResponse.json(
    {
      message: "Unable to reach the server. Please try again.",
      retCode: "503",
    },
    { status: 503 },
  );
}

// Safely extracts message from unknown catch values
// Avoids repeating `err instanceof Error ? err.message : "Unexpected error"` everywhere
export const getErrorMessage = (err: unknown): string =>
  err instanceof Error ? err.message : "Unexpected error";

// app/lib/api/ApiEndpoint.ts

export type Method = "GET" | "POST" | "PUT" | "DELETE";

export interface EndpointConfig {
  path: string; // backend path (e.g. "/types/:id") — ALSO used by the
  apiCode: string; // gateway apiCode for this endpoint
  isPublic: boolean;
  method: Method;
  requireAuth: boolean;
}

export const ENDPOINTS: Record<string, EndpointConfig> = {
  "REGISTER-LOGIN": {
    path: "/auth/register-login/otp",
    apiCode: "REGISTER-LOGIN",
    isPublic: true,
    method: "POST",
    requireAuth: false,
  },
} as const;

export type EndpointKey = keyof typeof ENDPOINTS;

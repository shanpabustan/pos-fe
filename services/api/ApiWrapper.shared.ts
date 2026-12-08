// services/api/ApiWrapper.shared.ts
// Server-only helpers shared by ApiWrapper.backend.ts and ApiWrapper.gateway.ts.
// Kept out of ApiHelper.ts because that file is imported by the client hook
// hooks/useApi.ts, and getAuthToken() needs next/headers — which Next.js
// forbids reaching from client-bundled code even transitively.

import { cookies } from "next/headers";
import { createAuthError } from "./ApiHelper";
import { decryptData } from "../helper/encryption";

// ────────────────────────────────────────────────────────────
// REQUEST OPTIONS
// ────────────────────────────────────────────────────────────

export interface RequestOptions<TReq> {
  body?: TReq;
  params?: Record<string, string>;
  query?: Record<string, string>;
  headers?: Record<string, string>;
}

// ────────────────────────────────────────────────────────────
// AUTH & ENVIRONMENT
// ────────────────────────────────────────────────────────────

export async function getAuthToken(): Promise<string> {
  const cookieStore = await cookies();
  const encryptedToken = cookieStore.get("auth_token")?.value;

  if (!encryptedToken) {
    throw createAuthError("Unauthorized");
  }

  try {
    const decryptedToken = decryptData(encryptedToken);
    if (!decryptedToken) {
      throw createAuthError("Invalid session");
    }
    return decryptedToken;
  } catch {
    throw createAuthError("Invalid session");
  }
}

export function getEnvVar(key: string): string {
  const value = process.env[key];
  if (!value) {
    throw new Error(`Environment variable ${key} is missing.`);
  }
  return value;
}

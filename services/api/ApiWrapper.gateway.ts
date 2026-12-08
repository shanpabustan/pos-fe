// services/api/ApiWrapper.gateway.ts

import crypto from "crypto";
import type { EndpointKey } from "./ApiEndpoint";
import { ENDPOINTS } from "./ApiEndpoint";
import {
  ApiRequestResult,
  createAuthError,
  createRequestError,
  type BackendApiResponse,
} from "./ApiHelper";
import {
  getAuthToken,
  getEnvVar,
  type RequestOptions,
} from "./ApiWrapper.shared";

// ── Gateway signature: Base64(HMAC-SHA256(key=appSeal, message=timestamp + ":" + payload)) ──

function generateGatewaySignature(timestamp: string, payload: string): string {
  const appSeal = getEnvVar("APP_SEAL");
  const message = `${timestamp}:${payload}`;
  return crypto.createHmac("sha256", appSeal).update(message).digest("base64");
}

// ── Derives an ordered pathParams array from the endpoint's :param path template ──

function buildPathParams(
  pathTemplate: string,
  params?: Record<string, string>,
): string[] | undefined {
  if (!params) return undefined;
  const keys = [...pathTemplate.matchAll(/:(\w+)/g)].map((m) => m[1]);
  const values = keys
    .map((k) => params[k])
    .filter((v): v is string => v !== undefined);
  return values.length > 0 ? values : undefined;
}

// ── The gateway wraps the backend's own response verbatim under `data` — same shape
// ApiWrapper.backend.ts casts its raw JSON to directly. ──
interface GatewayEnvelope<T> {
  responseTime: string;
  device: string;
  retCode: string;
  message: string;
  data: BackendApiResponse<T> | null;
}

// ── The gateway always answers with outer HTTP 200, even when the real backend behind it
// errored — the true result lives in the inner retCode. Anything that looks like a real
// HTTP error status (or the special "104" session-expired code) is treated as an error. ──

function isHttpErrorCode(code: string | undefined): boolean {
  const n = Number(code);
  return Number.isInteger(n) && n >= 400 && n <= 599;
}

async function sendGatewayRequest<TReq>(
  key: EndpointKey,
  options: RequestOptions<TReq>,
): Promise<Response> {
  const config = ENDPOINTS[key];
  const gatewayUrl = getEnvVar("GATEWAY_API_URL"); // single DNS for every call

  const pathParams = buildPathParams(config.path, options.params);

  const requestBody: Record<string, unknown> = {
    apiCode: config.apiCode,
    ...(pathParams ? { pathParams } : {}),
    ...(options.query ? { queryParams: options.query } : {}),
    ...(options.body ? { body: options.body } : {}),
  };

  const payload = JSON.stringify(requestBody);
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const signature = generateGatewaySignature(timestamp, payload);

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    appSeal: getEnvVar("APP_SEAL"),
    appCode: getEnvVar("APP_CODE"),
    "X-Signature": signature,
    "X-Timestamp": timestamp,
    ...options.headers,
  };

  if (config.requireAuth && !headers.Authorization) {
    const token = await getAuthToken();
    headers.Authorization = `Bearer ${token}`;
  }

  console.log(`API Request: ${config.apiCode} ${gatewayUrl}`);

  return fetch(gatewayUrl, {
    method: "POST", // gateway is ALWAYS POST, regardless of config.method
    headers,
    body: payload,
    cache: "no-store",
  });
}

export async function apiRequest<TReq = unknown, TRes = unknown>(
  key: EndpointKey,
  options: RequestOptions<TReq> = {},
): Promise<ApiRequestResult<TRes>> {
  const response = await sendGatewayRequest(key, options);
  const rawResult = (await response.json()) as GatewayEnvelope<TRes>;

  const inner = rawResult.data;
  const retCode = inner?.retCode ?? rawResult.retCode;

  // Normalize the gateway's envelope into your app's standard BackendApiResponse<T>
  const normalized: BackendApiResponse<TRes> = {
    response_time: rawResult.responseTime,
    device: rawResult.device,
    retCode,
    message: inner?.message ?? rawResult.message,
    data: inner?.data ?? null,
  };

  if (retCode === "104") {
    throw createAuthError(normalized.message, normalized);
  }

  if (isHttpErrorCode(retCode) || !response.ok) {
    const n = Number(retCode);

    // Backend signaled the error via retCode — trust its own (inner-first) message.
    if (Number.isInteger(n) && n >= 400 && n <= 599) {
      throw createRequestError(normalized.message, n, retCode, normalized);
    }

    // The gateway itself failed at the transport level — there's no reliable inner
    // response to read a message from, so use the gateway's own top-level message.
    if (response.status >= 400) {
      throw createRequestError(
        rawResult.message || `HTTP ${response.status}`,
        response.status,
        retCode,
        normalized,
      );
    }

    // Neither retCode nor transport status pins down what happened (e.g. an
    // unexpected 3xx from the gateway) — same treatment as a transport failure.
    throw createRequestError(
      rawResult.message || "Unexpected gateway response",
      500,
      retCode,
      normalized,
    );
  }

  // ✅ Only reached on success
  console.log("\n---------------------------------------------");
  console.log("API Response:", normalized);
  console.log("---------------------------------------------\n");

  return {
    data: normalized,
    status: response.status,
  };
}

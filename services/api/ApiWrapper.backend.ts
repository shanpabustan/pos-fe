// services/api/ApiWrapper.backend.ts

import type { EndpointKey } from "./ApiEndpoint";
import { ENDPOINTS } from "./ApiEndpoint";
import {
  ApiRequestResult,
  createRequestError,
  type BackendApiResponse,
} from "./ApiHelper";
import {
  getAuthToken,
  getEnvVar,
  type RequestOptions,
} from "./ApiWrapper.shared";

async function sendBackendRequest<TReq>(
  key: EndpointKey,
  options: RequestOptions<TReq>,
): Promise<Response> {
  const config = ENDPOINTS[key];
  const domain = getEnvVar("API_BASE_URL");
  const endpointPath = config.isPublic
    ? getEnvVar("API_BASE_URL_PUBLIC")
    : getEnvVar("API_BASE_URL_PRIVATE");
  const baseUrl = `${domain}${endpointPath}`;

  // Build path with params
  let path = config.path;
  if (options.params) {
    for (const [paramKey, value] of Object.entries(options.params)) {
      path = path.replace(`:${paramKey}`, encodeURIComponent(value));
    }
  }

  // Build URL with query
  const url = new URL(`${baseUrl}${path}`);
  if (options.query) {
    for (const [queryKey, value] of Object.entries(options.query)) {
      url.searchParams.set(queryKey, value);
    }
  }

  console.log(`API Request: ${config.method} ${url.toString()}`);

  // Setup headers
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...options.headers,
  };

  // Get Token from Cookies if:
  // 1. Config requires auth
  // 2. No custom Authorization header already provided
  if (config.requireAuth && !headers.Authorization) {
    const token = await getAuthToken();
    headers.Authorization = `Bearer ${token}`;
  }

  return fetch(url.toString(), {
    method: config.method,
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
    cache: "no-store",
  });
}

export async function apiRequest<TReq = unknown, TRes = unknown>(
  key: EndpointKey,
  options: RequestOptions<TReq> = {},
): Promise<ApiRequestResult<TRes>> {
  const response = await sendBackendRequest(key, options);
  const result = (await response.json()) as BackendApiResponse<TRes>;

  if (!response.ok) {
    throw createRequestError(
      result.message,
      response.status,
      result.retCode,
      result,
    );
  }

  // ✅ Only reached on success
  console.log("\n---------------------------------------------");
  console.log("API Response:", result);
  console.log("---------------------------------------------\n");
  return { data: result, status: response.status };
}

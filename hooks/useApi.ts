// useApi.ts
"use client";

import { BackendApiResponse, createRequestError } from "@/services/api/ApiHelper";
import { useCallback } from "react";
import { useRouter } from "next/navigation";

export function useApi() {
  const router = useRouter();

  const request = useCallback(
    async <T = unknown>(
      url: string,
      fetchOptions?: RequestInit,
    ): Promise<BackendApiResponse<T>> => {
      const response = await fetch(url, {
        ...fetchOptions,
        credentials: "include",
      });

      const data = (await response.json()) as BackendApiResponse<T>;

      const retCode = data.retCode;

      // Session expired — show the 401 page (there is no login page yet)
      if (response.status === 401 || retCode === "104") {
        router.push("/unauthorized");
        // Throw so the calling component's catch block exits cleanly
        throw createRequestError(data.message || "Session expired", 401, "104");
      }

      if (!response.ok) {
        throw createRequestError(
          data.message || `HTTP ${response.status}`,
          response.status,
          data.retCode,
        );
      }

      return data;
    },
    [router],
  );

  return { request };
}

// shared/api/hooks.ts — TanStack Query wrappers around api().
// Query keys are ["api", path, params], so a mutation can invalidate a whole
// resource with invalidateApi(qc, "/catalog/products").
"use client";

import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import { uuidv7 } from "@/shared/lib/uuid";
import { api, type ApiError, type Meta, type RequestOptions } from "./client";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyRow = Record<string, any>;
type Params = Record<string, string | number | boolean | undefined | null>;

export const apiKey = (path: string, params?: Params) => ["api", path, params ?? {}] as const;

export function invalidateApi(qc: QueryClient, ...prefixes: string[]) {
	return Promise.all(
		prefixes.map((p) =>
			qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === "api" && String(q.queryKey[1]).startsWith(p) }),
		),
	);
}

/** One page of a list endpoint. `meta.has_more` drives paging: the API gives no total. */
export function useApiList<T = AnyRow>(path: string, params?: Params, opts?: { enabled?: boolean; refetchInterval?: number }) {
	return useQuery({
		queryKey: apiKey(path, params),
		queryFn: async ({ signal }) => {
			const r = await api<T[] | { items?: T[] }>(path, { query: params, signal });
			const items = Array.isArray(r.data) ? r.data : ((r.data as { items?: T[] } | null)?.items ?? []);
			return { items, meta: r.meta as Meta | undefined };
		},
		enabled: opts?.enabled ?? true,
		refetchInterval: opts?.refetchInterval,
		placeholderData: (prev) => prev,
	});
}

/** A single record / object endpoint. */
export function useApiGet<T = AnyRow>(path: string | undefined, params?: Params, opts?: { enabled?: boolean; refetchInterval?: number }) {
	return useQuery({
		queryKey: apiKey(path ?? "", params),
		queryFn: async ({ signal }) => (await api<T>(path!, { query: params, signal })).data,
		enabled: !!path && (opts?.enabled ?? true),
		refetchInterval: opts?.refetchInterval,
	});
}

export type MutationVars<B> = { body?: B; path?: string; query?: Params; formData?: FormData };

/**
 * Create / post / patch. Sends an Idempotency-Key that is generated once per
 * "open the action" and reused on retries; it is replaced after a success,
 * so the next action gets a fresh key.
 */
export function useApiMutation<B = unknown, R = unknown>(config: {
	method: NonNullable<RequestOptions["method"]>;
	/** Fixed path, or leave out and pass `path` per call. */
	path?: string;
	invalidate?: string[];
	idempotent?: boolean;
	onSuccess?: (data: R) => void;
}) {
	const qc = useQueryClient();
	const key = useRef(uuidv7());
	return useMutation<R, ApiError, MutationVars<B>>({
		mutationFn: async (vars) => {
			const r = await api<R>(vars.path ?? config.path!, {
				method: config.method,
				body: vars.body,
				formData: vars.formData,
				query: vars.query,
				idempotencyKey: config.idempotent === false ? undefined : key.current,
			});
			return r.data;
		},
		onSuccess: async (data) => {
			key.current = uuidv7();
			if (config.invalidate?.length) await invalidateApi(qc, ...config.invalidate);
			config.onSuccess?.(data);
		},
	});
}

export function useIdempotencyKey() {
	const ref = useRef(uuidv7());
	return { get: () => ref.current, renew: () => (ref.current = uuidv7()) };
}

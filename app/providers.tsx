// app/providers.tsx — client-side providers (TanStack Query).
"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { isApiError } from "@/shared/api/client";
import { AccessWatcher } from "@/shared/auth/AccessWatcher";

export function Providers({ children }: { children: ReactNode }) {
	const [client] = useState(
		() =>
			new QueryClient({
				defaultOptions: {
					queries: {
						staleTime: 30_000,
						refetchOnWindowFocus: false,
						// Retry only transient failures, never 4xx.
						retry: (count, err) => count < 2 && (!isApiError(err) || err.status === 0 || err.status >= 500),
					},
				},
			}),
	);
	return (
		<QueryClientProvider client={client}>
			<AccessWatcher />
			{children}
		</QueryClientProvider>
	);
}

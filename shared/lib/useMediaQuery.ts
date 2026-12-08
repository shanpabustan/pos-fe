// shared/lib/useMediaQuery.ts — subscribe to a CSS media query (false on the server).
"use client";

import { useSyncExternalStore } from "react";

export function useMediaQuery(query: string): boolean {
	return useSyncExternalStore(
		(onChange) => {
			const m = window.matchMedia(query);
			m.addEventListener("change", onChange);
			return () => m.removeEventListener("change", onChange);
		},
		() => window.matchMedia(query).matches,
		() => false,
	);
}

/** A boolean kept in localStorage (wrapped in try/catch: storage can be blocked). */
export function readBool(key: string, fallback: boolean): boolean {
	try {
		const v = localStorage.getItem(key);
		return v === null ? fallback : v === "1";
	} catch {
		return fallback;
	}
}
export function writeBool(key: string, value: boolean) {
	try {
		localStorage.setItem(key, value ? "1" : "0");
	} catch {
		/* ignore */
	}
}

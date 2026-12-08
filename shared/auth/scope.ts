// shared/auth/scope.ts — the Back Office location switcher: the default
// location_id filter for lists. Persisted per browser; cleared on tenant switch.
"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

type ScopeState = {
	locationId?: string;
	setLocationId: (id?: string) => void;
	reset: () => void;
};

export const useScope = create<ScopeState>()(
	persist(
		(set) => ({
			locationId: undefined,
			setLocationId: (locationId) => set({ locationId }),
			reset: () => set({ locationId: undefined }),
		}),
		{ name: "bo-scope" },
	),
);

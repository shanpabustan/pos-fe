// shared/auth/AccessWatcher.tsx — a 403 means the user's access changed since
// the page was loaded. Don't show an error page: refetch the permissions so the
// menus and buttons re-filter themselves, and say so with a small toast.
// (Frontend-Build.md §2.2; SKILL.md §1.5.) The API client raises the event.
"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { useAppToast } from "@/shared/ui/ToastContainer";

export function AccessWatcher() {
	const qc = useQueryClient();
	const toast = useAppToast();
	const last = useRef(0);
	useEffect(() => {
		const onChange = () => {
			// One notice at a time, even if several requests fail together.
			if (Date.now() - last.current < 8000) return;
			last.current = Date.now();
			void qc.invalidateQueries({ queryKey: ["auth", "me"] });
			toast.info("Your access changed. The menu has been refreshed.");
		};
		window.addEventListener("access-changed", onChange);
		return () => window.removeEventListener("access-changed", onChange);
	}, [qc, toast]);
	return null;
}

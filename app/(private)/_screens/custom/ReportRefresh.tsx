"use client";

import { RefreshCw } from "lucide-react";
import { describeError } from "@/shared/api/client";
import { useApiMutation } from "@/shared/api/hooks";
import { Gate } from "@/shared/auth/session";
import { todayISO } from "@/shared/lib/format";
import { Button } from "@/shared/ui/Button";
import { useAppToast } from "@/shared/ui/ToastContainer";

/** Recomputes the last 7 days of report tables now (they otherwise refresh hourly). */
export function ReportRefresh() {
	const toast = useAppToast();
	const refresh = useApiMutation({ method: "POST", path: "/reports/refresh", invalidate: ["/reports", "/inventory"], onSuccess: () => toast.success("Reports refreshed.") });
	return (
		<Gate perm="reports.view">
			<Button
				variant="secondary"
				leftIcon={<RefreshCw />}
				loading={refresh.isPending}
				onClick={() => {
					const to = todayISO();
					const d = new Date();
					d.setDate(d.getDate() - 7);
					const from = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
					refresh.mutate({ body: { from, to } }, { onError: (e) => toast.error(describeError(e)) });
				}}
			>
				Refresh data
			</Button>
		</Gate>
	);
}

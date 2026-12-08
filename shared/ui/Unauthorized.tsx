// shared/ui/Unauthorized.tsx — shown (via app/(private)/unauthorized) when
// proxy.ts blocks a private page, and when useApi() sees an expired session.
import Link from "next/link";
import { Lock } from "lucide-react";
import { buttonStyles } from "./Button";
import { StatusScreen } from "./StatusScreen";

export default function Unauthorized({
	message = "You don't have permission to view this page, or your session has expired. If you think you should have access, contact your administrator.",
	fullPage = false,
}: {
	message?: string;
	/** Full viewport with logo (outside the app shell). */
	fullPage?: boolean;
}) {
	return (
		<StatusScreen
			fullPage={fullPage}
			icon={Lock}
			tone="danger"
			code="401"
			title="You don't have access"
			message={message}
			actions={
				<>
					<Link href="/dashboard" className={buttonStyles()}>
						Go to dashboard
					</Link>
					<Link href="/" className={buttonStyles({ variant: "neutral" })}>
						Back to homepage
					</Link>
				</>
			}
		/>
	);
}

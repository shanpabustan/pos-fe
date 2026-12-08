// shared/ui/NotFound.tsx — 404 screen. Used by app/not-found.tsx (full page),
// app/(public)/not-found and the in-app example at /error-handler/404.
import Link from "next/link";
import { BookOpen, LayoutDashboard, SearchX, Users } from "lucide-react";
import { buttonStyles } from "./Button";
import { StatusScreen } from "./StatusScreen";

export type NotFoundProps = {
	message?: string;
	/** Full viewport with logo (outside the app shell). */
	fullPage?: boolean;
};

export default function NotFound({
	message = "The page you're looking for doesn't exist or has been moved. Check the address, or pick up from one of these pages.",
	fullPage = true,
}: NotFoundProps) {
	return (
		<StatusScreen
			fullPage={fullPage}
			icon={SearchX}
			tone="warning"
			code="404"
			title="Page not found"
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
			links={[
				{ href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, note: "Your overview" },
				{ href: "/sales", label: "Sales", icon: Users, note: "Recent sales and receipts" },
				{ href: "/components", label: "Components", icon: BookOpen, note: "UI library" },
			]}
		/>
	);
}

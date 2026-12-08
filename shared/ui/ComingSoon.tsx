// shared/ui/ComingSoon.tsx — placeholder for features that aren't built yet.
import Link from "next/link";
import { BookOpen, Construction, LayoutDashboard, UserRound } from "lucide-react";
import { buttonStyles } from "./Button";
import { StatusScreen } from "./StatusScreen";

export type ComingSoonProps = {
	featureTitle: string;
	/** Full viewport with logo (outside the app shell). */
	fullPage?: boolean;
};

export function ComingSoon({ featureTitle, fullPage = false }: ComingSoonProps) {
	return (
		<StatusScreen
			fullPage={fullPage}
			icon={Construction}
			tone="warning"
			badge={
				<span className="inline-flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700">
					<span className="relative flex size-2">
						<span className="absolute inline-flex size-full animate-ping rounded-full bg-amber-600 opacity-60 motion-reduce:hidden" />
						<span className="relative inline-flex size-2 rounded-full bg-amber-600" />
					</span>
					In development
				</span>
			}
			title="Stay tuned"
			message={
				<>
					We&apos;re building <strong className="font-semibold text-text-900">{featureTitle}</strong>. It isn&apos;t ready
					yet, but it&apos;s on the way. In the meantime, these are ready to use.
				</>
			}
			actions={
				<Link href="/dashboard" className={buttonStyles({ variant: "neutral" })}>
					Back to dashboard
				</Link>
			}
			links={[
				{ href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, note: "Your overview" },
				{ href: "/profile", label: "Profile", icon: UserRound, note: "Your details" },
				{ href: "/components", label: "Components", icon: BookOpen, note: "UI library" },
			]}
		/>
	);
}

// app/(private)/layout.tsx — signed-in area: sidebar + header + content.
// Auth is gated in proxy.ts (PRIVATE_PAGE_PREFIXES), which rewrites
// unauthenticated requests to /unauthorized (also in this group) before this renders. Keep
// PRIVATE_PAGE_PREFIXES in sync with the routes in this folder.
// Navigation, page titles and breadcrumbs live in shared/layout/navigation.ts.
import AppShell from "@/shared/layout/AppShell";

export default function PrivateLayout({ children }: LayoutProps<"/">) {
	return <AppShell>{children}</AppShell>;
}

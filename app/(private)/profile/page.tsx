// app/(private)/profile/page.tsx — the signed-in user's profile settings.
// Opened from "Profile settings" in the header's profile card. The header
// title and breadcrumb come from OTHER_PAGES in shared/layout/navigation.ts.
import type { Metadata } from "next";
import { ProfileSettingsView } from "./components/ProfileSettingsView";

export const metadata: Metadata = { title: "Profile Settings" };

export default function ProfilePage() {
	return <ProfileSettingsView />;
}

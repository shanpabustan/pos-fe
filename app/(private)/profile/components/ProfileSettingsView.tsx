"use client";

import { useRouter } from "next/navigation";
import { Bell, Briefcase, CircleUserRound, ImageIcon, Phone } from "lucide-react";
import { USER_MOCK } from "@/mockData";
import { useProfileStore } from "@/shared/stores/profileStore";
import { ReviewField } from "@/shared/ui/DetailsCard";
import { AvatarPicker, ProfileHero, SettingsLayout, SettingsSection } from "@/shared/ui/ProfileSettings";
import { StatusBadge } from "@/shared/ui/StatusBadge";
import { ThemeToggle } from "@/shared/ui/ThemeToggle";
import { Toggle } from "@/shared/ui/Toggle";
import { useAppToast } from "@/shared/ui/ToastContainer";

const SECTIONS = [
	{ id: "personal", label: "Personal Information", icon: CircleUserRound },
	{ id: "work", label: "Work Information", icon: Briefcase },
	{ id: "contact", label: "Contact Details", icon: Phone },
	{ id: "notifications", label: "Notifications", icon: Bell },
	{ id: "avatar", label: "Change Avatar", icon: ImageIcon },
];

export function ProfileSettingsView() {
	const router = useRouter();
	const toast = useAppToast();
	const avatarSrc = useProfileStore((s) => s.avatarSrc);
	const setAvatarSrc = useProfileStore((s) => s.setAvatarSrc);
	const u = USER_MOCK;

	return (
		<div className="space-y-6">
			<ProfileHero
				name={u.name}
				avatarSrc={avatarSrc}
				id={u.staffId}
				onBack={() => (window.history.length > 1 ? router.back() : router.push("/dashboard"))}
				action={<ThemeToggle variant="label" />}
			/>

			<SettingsLayout sections={SECTIONS}>
				<SettingsSection id="personal" title="Personal Information">
					<ReviewField label="Full name" value={u.name} />
					<ReviewField label="Staff ID" value={u.staffId} />
					<ReviewField label="Birthday" value={u.birthday} />
					<ReviewField label="Gender" value={u.gender} />
				</SettingsSection>
				<SettingsSection id="work" title="Work Information">
					<ReviewField label="Role" value={u.role} />
					<ReviewField label="Institution" value={u.institution} />
					<ReviewField label="Branch" value={u.branch} />
					<ReviewField label="Status" value={<StatusBadge status={u.status} size="sm" />} />
				</SettingsSection>
				<SettingsSection id="contact" title="Contact Details">
					<ReviewField label="Contact number" value={u.contact} />
					<ReviewField label="Email" value={u.email} />
				</SettingsSection>
				<SettingsSection id="notifications" title="Notifications" raw>
					{/* Applies immediately, so toggles (not checkboxes + Save). Not persisted yet. */}
					<div className="flex flex-col gap-5">
						<Toggle
							label="Email notifications"
							description="Approvals and escalations assigned to you."
							defaultChecked
							onCheckedChange={(on) => toast.info(on ? "Email notifications on." : "Email notifications off.")}
						/>
						<Toggle
							label="SMS alerts"
							description="Only for overdue accounts."
							onCheckedChange={(on) => toast.info(on ? "SMS alerts on." : "SMS alerts off.")}
						/>
					</div>
				</SettingsSection>
				<SettingsSection id="avatar" title="Profile Avatar" raw>
					<AvatarPicker
						name={u.name}
						value={avatarSrc}
						onChange={(src) => {
							setAvatarSrc(src);
							toast.success(src ? "Profile avatar updated." : "Profile avatar removed.");
						}}
					/>
				</SettingsSection>
			</SettingsLayout>
		</div>
	);
}

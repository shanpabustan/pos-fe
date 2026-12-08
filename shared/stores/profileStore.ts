// shared/stores/profileStore.ts — the signed-in user's chosen avatar, shared
// by the header, the profile card and /profile (zustand).
// In memory only: uploaded photos are blob: URLs that don't survive a
// reload. Replace with a real upload API when one exists.
import { create } from "zustand";

type ProfileState = {
	avatarSrc?: string;
	setAvatarSrc: (src?: string) => void;
};

export const useProfileStore = create<ProfileState>((set, get) => ({
	avatarSrc: undefined,
	setAvatarSrc: (src) => {
		const prev = get().avatarSrc;
		if (prev?.startsWith("blob:") && prev !== src) URL.revokeObjectURL(prev);
		set({ avatarSrc: src });
	},
}));

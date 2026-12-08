// shared/pos/roster.ts — offline cashier sign-in (Frontend-Build.md §6.5).
// The device keeps an encrypted roster from GET /devices/roster: each member's
// argon2id PIN hash and the permissions they hold at this site. Offline, the
// cashier enters employee code + PIN and the PIN is checked locally. This file
// also does the local lockout and the expiry wipe.
"use client";

import { argon2Verify } from "hash-wasm";
import { api } from "@/shared/api/client";
import { decryptJson, encryptJson } from "@/shared/offline/secure";
import { getMeta, setMeta } from "@/shared/offline/store";

export type RosterMember = { membership_id: string; display_name: string; employee_code: string; pin_hash?: string; permissions: string[] };
export type Roster = { valid_until?: string; offline_pin_enabled: boolean; max_failed_attempts: number; members: RosterMember[]; fetchedAt: string };

const LOCK_MS = 15 * 60_000;
type Lockouts = Record<string, { fails: number; lockedUntil?: number }>;

/** Refresh on every online start, after PIN changes, and at least every few hours. */
export async function pullRoster(): Promise<Roster> {
	const r = await api<Partial<Roster>>("/devices/roster", { noRedirect: true });
	const roster: Roster = {
		valid_until: r.data.valid_until,
		offline_pin_enabled: r.data.offline_pin_enabled !== false,
		max_failed_attempts: Number(r.data.max_failed_attempts ?? 5),
		members: r.data.members ?? [],
		fetchedAt: new Date().toISOString(),
	};
	await setMeta("roster", await encryptJson(roster));
	return roster;
}

export async function loadRoster(): Promise<Roster | undefined> {
	const raw = await getMeta<string>("roster");
	return raw ? decryptJson<Roster>(raw) : undefined;
}

export async function rosterAge(): Promise<number> {
	const r = await loadRoster();
	return r ? Date.now() - new Date(r.fetchedAt).getTime() : Infinity;
}

export type OfflineResult = { ok: true; member: RosterMember } | { ok: false; message: string };

export async function verifyOffline(employeeCode: string, pin: string): Promise<OfflineResult> {
	const roster = await loadRoster();
	if (!roster) return { ok: false, message: "This till has no offline sign-in data yet. Connect once and sign in online." };
	if (!roster.offline_pin_enabled) return { ok: false, message: "Offline sign-in is disabled for this organisation." };
	if (roster.valid_until && new Date(roster.valid_until).getTime() < Date.now()) {
		// Expired: wipe it. Offline sign-in stays refused until the till is back online.
		await setMeta("roster", null);
		return { ok: false, message: "Offline sign-in has expired. Connect to the internet to renew it." };
	}
	const code = employeeCode.trim().toLowerCase();
	const member = roster.members.find((m) => m.employee_code.toLowerCase() === code);
	const locks = (await getMeta<Lockouts>("lockouts")) ?? {};
	const key = member?.membership_id ?? `unknown:${code}`;
	const lock = locks[key];
	if (lock?.lockedUntil && lock.lockedUntil > Date.now()) {
		return { ok: false, message: `Too many wrong PINs. Try again in ${Math.ceil((lock.lockedUntil - Date.now()) / 60000)} min, or ask a supervisor.` };
	}
	let good = false;
	if (member?.pin_hash) {
		try {
			good = await argon2Verify({ password: pin, hash: member.pin_hash });
		} catch {
			good = false;
		}
	}
	if (good && member) {
		delete locks[key];
		await setMeta("lockouts", locks);
		return { ok: true, member };
	}
	const fails = (lock?.fails ?? 0) + 1;
	locks[key] = fails >= roster.max_failed_attempts ? { fails: 0, lockedUntil: Date.now() + LOCK_MS } : { fails };
	await setMeta("lockouts", locks);
	return { ok: false, message: fails >= roster.max_failed_attempts ? "Too many wrong PINs. Locked for 15 minutes." : "Employee code or PIN is incorrect." };
}

/** Member lookup for an offline supervisor override: PIN plus the permission they need. */
export async function verifyOfflineSupervisor(employeeCode: string, pin: string, permission: string): Promise<OfflineResult> {
	const r = await verifyOffline(employeeCode, pin);
	if (!r.ok) return r;
	return r.member.permissions.includes(permission) ? r : { ok: false, message: "This person can't approve that action." };
}

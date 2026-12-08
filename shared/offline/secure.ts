// shared/offline/secure.ts — encrypts sensitive local data (the cashier roster)
// at rest. A non-extractable AES-GCM key is created once and kept in the local
// store, so scripts can use it but cannot read it out. In Electron the same
// job is done by safeStorage in the main process (Frontend-Build.md §9.3).
"use client";

import { getMeta, setMeta } from "./store";

async function key(): Promise<CryptoKey> {
	const existing = await getMeta<CryptoKey>("cryptoKey");
	if (existing) return existing;
	const k = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
	await setMeta("cryptoKey", k);
	return k;
}

const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b instanceof Uint8Array ? b : new Uint8Array(b))));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function encryptJson(value: unknown): Promise<string> {
	const iv = crypto.getRandomValues(new Uint8Array(12));
	const data = new TextEncoder().encode(JSON.stringify(value));
	const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(), data);
	return `${b64(iv)}.${b64(ct)}`;
}

export async function decryptJson<T>(payload: string): Promise<T | undefined> {
	try {
		const [iv, ct] = payload.split(".");
		const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv) }, await key(), unb64(ct));
		return JSON.parse(new TextDecoder().decode(pt)) as T;
	} catch {
		return undefined;
	}
}

// shared/offline/store.ts — the POS's local data (Frontend-Build.md §9.3).
// `OfflineStore` is the one interface the POS talks to. Two implementations:
//   • Electron (production): SQLite in the main process, exposed as window.pos.db
//   • Browser (dev / fallback): IndexedDB, below
// Both hold the same tables, so the Electron shell can be added without
// touching the POS screens.
"use client";

export const TABLES = ["products", "variants", "barcodes", "prices", "availability", "tenders", "discount_types", "outbox", "meta"] as const;
export type Table = (typeof TABLES)[number];

export interface OfflineStore {
	/** Insert or replace rows. Each table has its own key (see KEYS). */
	putMany(table: Table, rows: Record<string, unknown>[]): Promise<void>;
	get<T = Record<string, unknown>>(table: Table, key: string): Promise<T | undefined>;
	getAll<T = Record<string, unknown>>(table: Table): Promise<T[]>;
	remove(table: Table, key: string): Promise<void>;
	clear(table: Table): Promise<void>;
	count(table: Table): Promise<number>;
}

/** Primary key field per table. */
export const KEYS: Record<Table, string> = {
	products: "id",
	variants: "id",
	barcodes: "barcode",
	prices: "variant_id",
	availability: "variant_id",
	tenders: "id",
	discount_types: "id",
	outbox: "client_txn_id",
	meta: "key",
};

declare global {
	interface Window {
		/** Set by the Electron preload script. Absent in a plain browser. */
		pos?: {
			db?: OfflineStore;
			print?: (receipt: unknown) => Promise<void>;
			drawer?: { open: () => Promise<void> };
			scale?: { read: () => Promise<string> };
		};
	}
}

function openDb(): Promise<IDBDatabase> {
	return new Promise((resolve, reject) => {
		const req = indexedDB.open("posmms-offline", 2);
		req.onupgradeneeded = () => {
			for (const t of TABLES) if (!req.result.objectStoreNames.contains(t)) req.result.createObjectStore(t, { keyPath: KEYS[t] });
		};
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error);
	});
}

const done = <T,>(r: IDBRequest<T>) => new Promise<T>((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const txDone = (tx: IDBTransaction) => new Promise<void>((res, rej) => { tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error); });

function idbStore(): OfflineStore {
	let dbp: Promise<IDBDatabase> | undefined;
	const db = () => (dbp ??= openDb());
	return {
		async putMany(table, rows) {
			if (!rows.length) return;
			const tx = (await db()).transaction(table, "readwrite");
			const os = tx.objectStore(table);
			rows.forEach((r) => os.put(r));
			await txDone(tx);
		},
		async get<T>(table: Table, key: string) {
			return (await done((await db()).transaction(table).objectStore(table).get(key))) as T | undefined;
		},
		async getAll<T>(table: Table) {
			return (await done((await db()).transaction(table).objectStore(table).getAll())) as T[];
		},
		async remove(table, key) {
			const tx = (await db()).transaction(table, "readwrite");
			tx.objectStore(table).delete(key);
			await txDone(tx);
		},
		async clear(table) {
			const tx = (await db()).transaction(table, "readwrite");
			tx.objectStore(table).clear();
			await txDone(tx);
		},
		async count(table) {
			return done((await db()).transaction(table).objectStore(table).count());
		},
	};
}

let instance: OfflineStore | undefined;
export function getOfflineStore(): OfflineStore {
	return (instance ??= typeof window !== "undefined" && window.pos?.db ? window.pos.db : idbStore());
}

// Small typed helpers over the `meta` table.
export async function getMeta<T>(key: string): Promise<T | undefined> {
	return (await getOfflineStore().get<{ key: string; value: T }>("meta", key))?.value;
}
export const setMeta = <T,>(key: string, value: T) => getOfflineStore().putMany("meta", [{ key, value }]);

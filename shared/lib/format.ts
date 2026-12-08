// shared/lib/format.ts — display formatting for dates, labels and CSV.
// Timestamps from the API are UTC ISO-8601: render them in the LOCATION's
// timezone, not the browser's. `business_date` is a plain date: show it as is.

export function formatDateTime(iso?: string | null, timeZone?: string): string {
	if (!iso) return "–";
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return String(iso);
	try {
		return new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone }).format(d);
	} catch {
		return new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeStyle: "short" }).format(d);
	}
}

/** A plain calendar date ("2026-11-27"). Never shifted by a timezone. */
export function formatDate(date?: string | null): string {
	if (!date) return "–";
	const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(date);
	if (!m) return String(date);
	const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
	return `${months[Number(m[2]) - 1]} ${Number(m[3])}, ${m[1]}`;
}

/** "unit_price" → "Unit price". */
export function humanize(key: string): string {
	const s = key.replace(/_id$/, "").replace(/[_-]+/g, " ").trim();
	return s.charAt(0).toUpperCase() + s.slice(1);
}

export const todayISO = () => {
	const d = new Date();
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export function toCsv(rows: (string | number | null | undefined)[][]): string {
	const esc = (v: string | number | null | undefined) => {
		const s = v === null || v === undefined ? "" : String(v);
		// Neutralise spreadsheet formulas in user-entered text.
		const safe = /^[=+\-@]/.test(s) && Number.isNaN(Number(s)) ? `'${s}` : s;
		return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
	};
	return rows.map((r) => r.map(esc).join(",")).join("\n");
}

export function downloadText(filename: string, text: string, type = "text/csv;charset=utf-8") {
	const url = URL.createObjectURL(new Blob([text], { type }));
	const a = document.createElement("a");
	a.href = url;
	a.download = filename;
	a.click();
	URL.revokeObjectURL(url);
}

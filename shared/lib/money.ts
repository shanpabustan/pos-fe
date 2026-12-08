// shared/lib/money.ts — decimal-safe money and quantity helpers.
// The API sends money and quantities as decimal strings ("35.00", "0.250").
// Never put them through JS `number` arithmetic: use these helpers.
import Decimal from "decimal.js";

export type Dec = Decimal.Value;
export { Decimal };

export const dec = (v: Dec | null | undefined) => {
	try {
		return new Decimal(v === null || v === undefined || v === "" ? 0 : v);
	} catch {
		return new Decimal(0);
	}
};

/** Fixed-decimals string for sending to the API. */
export const toMoney = (v: Dec, places = 2) => dec(v).toDecimalPlaces(places, Decimal.ROUND_HALF_UP).toFixed(places);
export const toQty = (v: Dec, places = 3) => dec(v).toDecimalPlaces(places, Decimal.ROUND_HALF_UP).toFixed(places);

export const add = (...v: Dec[]) => v.reduce<Decimal>((a, b) => a.plus(dec(b)), new Decimal(0));
export const mul = (a: Dec, b: Dec) => dec(a).times(dec(b));
export const sub = (a: Dec, b: Dec) => dec(a).minus(dec(b));

const CURRENCY = "PHP";

/** "₱1,234.50". Uses Intl for grouping, but the digits come from Decimal, not a float. */
export function formatMoney(v: Dec | null | undefined, currency = CURRENCY): string {
	const d = dec(v);
	const fixed = d.abs().toFixed(2);
	const [int, frac] = fixed.split(".");
	const symbol = currency === "PHP" ? "₱" : currency === "USD" ? "$" : `${currency} `;
	const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
	return `${d.isNegative() && !d.isZero() ? "-" : ""}${symbol}${grouped}.${frac}`;
}

/** Quantities: up to 3 decimals, trailing zeros trimmed unless weighed. */
export function formatQty(v: Dec | null | undefined, weighed = false): string {
	const d = dec(v);
	return weighed ? d.toFixed(3) : d.toDecimalPlaces(3).toString();
}

/** Accepts only a plain non-negative decimal like "12", "12.5", ".5". */
export const isDecimalString = (s: string) => /^\d*\.?\d+$|^\d+\.$/.test(s.trim());

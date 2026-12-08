// shared/screens/types.ts — config types for the Back Office screen framework.
// A screen is data: path, columns, filters, form fields, row actions. Most
// Back Office pages are one ResourceConfig rendered by <ResourceScreen>.
import type { ReactNode } from "react";
import type { Guard } from "@/shared/auth/session";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Row = Record<string, any>;
export type Option = { value: string; label: string };

export type ColKind = "text" | "money" | "qty" | "status" | "date" | "datetime" | "bool" | "mono" | "badge";

export type Column = {
	key: string;
	header: string;
	kind?: ColKind;
	align?: "left" | "center" | "right";
	/** Custom cell. Also used for CSV when `csv` is not given. */
	render?: (row: Row) => ReactNode;
	/** Plain value for CSV export. Defaults to row[key]. */
	csv?: (row: Row) => string | number | null | undefined;
	module?: string;
};

export type FieldType =
	| "text"
	| "email"
	| "password"
	| "textarea"
	| "integer"
	| "number"
	| "money"
	| "qty"
	| "select"
	| "lookup"
	| "checkbox"
	| "date"
	| "json"
	| "variant";

export type Lookup = {
	path: string;
	params?: Record<string, string | number | boolean>;
	valueKey?: string;
	/** Key or function that makes the option label. */
	label?: string | ((row: Row) => string);
};

export type FieldDef = {
	name: string;
	label: string;
	type?: FieldType;
	required?: boolean;
	helper?: string;
	placeholder?: string;
	options?: Option[];
	lookup?: Lookup;
	default?: string | boolean;
	/** Shown only when creating / only when editing. */
	createOnly?: boolean;
	editOnly?: boolean;
	module?: string;
	/** Sent as-is (string) even for numeric types. Money and qty are always strings. */
	asString?: boolean;
};

export type FilterDef = {
	key: string;
	label: string;
	type?: "select" | "date" | "text" | "checkbox";
	options?: Option[];
	lookup?: Lookup;
};

export type RowAction = {
	label: string;
	guard?: Guard;
	method?: "POST" | "PUT" | "PATCH" | "DELETE";
	path: (row: Row) => string;
	/** `input` holds the remarks (as `remarks`) and any values typed into `inputs`. */
	body?: (row: Row, input: Row) => unknown;
	/** Asks for values in a dialog before running (amount to load, reason, …). */
	inputs?: FieldDef[];
	when?: (row: Row) => boolean;
	confirm?: {
		title: string;
		description?: string;
		notice?: string;
		remarks?: boolean | { label?: string; placeholder?: string; required?: boolean };
		/** Destructive confirm: the user must type this text (e.g. the customer's name). */
		typeToConfirm?: (row: Row) => string;
	};
	destructive?: boolean;
	primary?: boolean;
	success?: string;
};

export type SecretReveal = { title: string; label: string; value: string; note?: string };

export type DocumentSpec = {
	/** Row key holding the lines array. */
	linesKey?: string;
	lineFields: FieldDef[];
	/** Columns for the lines grid on the detail page. */
	lineColumns: Column[];
	statusKey?: string;
	docNoKey?: string;
	/** Allow ticking "Post immediately" on create (goods receipts). */
	postOnCreate?: boolean;
	/** Posting is irreversible: describe what it will do. */
	postSummary?: (row: Row) => string;
};

export type ResourceConfig = {
	title: string;
	description?: string;
	path: string;
	guard: Guard;
	columns: Column[];
	filters?: FilterDef[];
	/** Query param for the search box (default "q"). `false` hides it. */
	search?: string | false;
	defaultParams?: Record<string, string | number | boolean>;
	/** Adds the Back Office location switcher's value under this query param. */
	scopeParam?: string;
	idKey?: string;
	rowLabel?: (row: Row) => string;
	create?: {
		guard: Guard;
		label: string;
		title?: string;
		fields: FieldDef[];
		path?: string;
		build?: (values: Row) => Row;
		/** Return a secret to show once after creating (webhook secret, card number). */
		secret?: (response: Row) => SecretReveal | undefined;
	};
	edit?: {
		guard: Guard;
		fields: FieldDef[];
		path: (row: Row) => string;
		method?: "PATCH" | "PUT";
		build?: (values: Row, row: Row) => Row;
		/** Ask before saving (e.g. a change that applies to many tenants). Return the message to show. */
		confirm?: (values: Row, row: Row) => string | undefined;
	};
	actions?: RowAction[];
	document?: DocumentSpec;
	/** Rows that cannot be changed here (e.g. time-boxed platform support access): no Edit or actions. */
	locked?: (row: Row) => boolean;
	/** Row click goes to this page instead of opening the detail drawer. */
	href?: (row: Row) => string;
	/** Extra content in the detail drawer. */
	detail?: (row: Row) => ReactNode;
	/** Row-level secret reveal for actions (e.g. rotate webhook secret). */
	actionSecret?: (label: string, response: Row) => SecretReveal | undefined;
	toolbar?: ReactNode;
	emptyTitle?: string;
	emptyHint?: string;
	/** Poll interval in ms (e.g. dashboards). */
	refetchInterval?: number;
};

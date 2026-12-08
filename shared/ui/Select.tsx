// shared/ui/Select.tsx — native <select> styled like Input (same box, focus
// ring and error state). The library had no select; this keeps one native,
// accessible control instead of a custom listbox.
//
//   <Field label="Status"><Select value={v} onChange={…} options={[{ value: "a", label: "A" }]} placeholder="Any" /></Field>
"use client";

import { ChevronDown } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/shared/lib/cn";
import { useFieldControl } from "./Field";
import { controlStyles } from "./Input";

export type SelectOption = { value: string; label: string; disabled?: boolean };

export type SelectProps = Omit<ComponentProps<"select">, "size"> & {
	options: SelectOption[];
	/** Label for the empty option. Leave out to have no empty option. */
	placeholder?: string;
	invalid?: boolean;
	/** Applies to the outer box (layout only). */
	className?: string;
};

export function Select({ options, placeholder, invalid: invalidProp, className, id: idProp, disabled: disabledProp, required: requiredProp, ...props }: SelectProps) {
	const { id, invalid, disabled, required, describedBy } = useFieldControl({
		id: idProp,
		invalid: invalidProp,
		disabled: disabledProp,
		required: requiredProp,
		"aria-describedby": props["aria-describedby"],
	});
	return (
		<div className={cn(controlStyles({ invalid }), "relative h-9 px-3", className)}>
			<select
				{...props}
				id={id}
				disabled={disabled}
				required={required}
				aria-invalid={invalid || undefined}
				aria-describedby={describedBy}
				className="h-full w-full min-w-0 cursor-pointer appearance-none bg-transparent pr-6 outline-none disabled:cursor-not-allowed"
			>
				{placeholder !== undefined && <option value="">{placeholder}</option>}
				{options.map((o) => (
					<option key={o.value} value={o.value} disabled={o.disabled}>
						{o.label}
					</option>
				))}
			</select>
			<ChevronDown aria-hidden className="pointer-events-none absolute right-3" />
		</div>
	);
}

"use client";

import { FieldError } from "@/components/ui/field-error";
import { INPUT_CLASS } from "@/components/ui/styles";
import { formatLongDate } from "@/lib/format";

interface DetailsFieldsProps {
  state: { readonly name: string; readonly date: string };
  errors: Record<string, string>;
  onChange: (patch: { name?: string; date?: string }) => void;
}

/** Tournament name and date, shared by Create (Details step) and Edit tournament. */
export function DetailsFields({ state, errors, onChange }: DetailsFieldsProps) {
  return (
    <div className="flex flex-col gap-4">
      <label className="flex flex-col gap-1.5">
        <span className="font-semibold">Tournament name</span>
        <input
          value={state.name}
          maxLength={100}
          onChange={(e) => onChange({ name: e.currentTarget.value })}
          placeholder="Friday Americano"
          className={INPUT_CLASS}
        />
        <FieldError message={errors.name} />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="font-semibold">Date</span>
        <input
          type="date"
          value={state.date}
          onChange={(e) => onChange({ date: e.currentTarget.value })}
          aria-describedby="date-readable"
          className={INPUT_CLASS}
        />
        {/* The picker's own format follows the device language; spell the date out. */}
        <span id="date-readable" aria-live="polite" className="text-muted text-sm font-semibold">
          {formatLongDate(state.date) ?? "Pick a date"}
        </span>
        <FieldError message={errors.date} />
      </label>
    </div>
  );
}

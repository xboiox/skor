import type { Gender } from "@/lib/validation/tournament";

export const GENDER_LABEL: Record<Gender, string> = { m: "Man", w: "Woman" };
const GENDERS_IN_ORDER: readonly Gender[] = ["m", "w"];

const STROKE = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinejoin: "round",
  strokeLinecap: "round",
} as const;

/** King (sharp points) for men, queen (rounded points topped with pearls) for women: shapes differ, not just colour. */
export function CrownIcon({ gender, className }: { gender: Gender; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      {gender === "m" ? (
        <path d="M4 17 3 7l5 4 4-7 4 7 5-4-1 10Z" {...STROKE} />
      ) : (
        <>
          <path
            d="M4 17V11c2 1.5 3.5 1 4-2 1 3 3 3 4-3 1 6 3 6 4 3 .5 3 2 3.5 4 2v6Z"
            {...STROKE}
          />
          <circle cx="8" cy="6.5" r="1.3" {...STROKE} />
          <circle cx="12" cy="3.5" r="1.3" {...STROKE} />
          <circle cx="16" cy="6.5" r="1.3" {...STROKE} />
        </>
      )}
      <path d="M4 20h16" {...STROKE} />
    </svg>
  );
}

/** A fixed slot left of a name, so names line up whether or not a gender is set. */
export function GenderMark({
  gender,
  className = "size-4",
}: {
  gender: Gender | null;
  className?: string;
}) {
  return (
    <span className={`text-muted inline-flex shrink-0 ${className}`}>
      {gender && (
        <>
          <CrownIcon gender={gender} className="size-full" />
          <span className="sr-only">{GENDER_LABEL[gender].toLowerCase()}, </span>
        </>
      )}
    </span>
  );
}

interface GenderPickerProps {
  /** Whose gender, for the group's label. */
  name: string;
  value: Gender | null;
  /** The new value: tapping the chosen one again gives null. */
  onChange: (gender: Gender | null) => void;
  /** Compact = icon-only 44px squares (list rows); wide = icon + word. */
  isCompact?: boolean;
  disabled?: boolean;
}

export function GenderPicker({
  name,
  value,
  onChange,
  isCompact = false,
  disabled,
}: GenderPickerProps) {
  return (
    <div
      role="group"
      aria-label={`Gender for ${name}`}
      className={isCompact ? "flex shrink-0 gap-1" : "grid grid-cols-2 gap-2"}
    >
      {GENDERS_IN_ORDER.map((gender) => {
        const isPressed = value === gender;
        return (
          <button
            key={gender}
            type="button"
            aria-pressed={isPressed}
            aria-label={isCompact ? GENDER_LABEL[gender] : undefined}
            disabled={disabled}
            onClick={() => onChange(isPressed ? null : gender)}
            className={`flex items-center justify-center gap-2 rounded-xl border font-bold disabled:opacity-60 ${
              isCompact ? "size-11" : "min-h-12"
            } ${
              isPressed
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-surface text-muted"
            }`}
          >
            <CrownIcon gender={gender} className="size-5" />
            {!isCompact && GENDER_LABEL[gender]}
          </button>
        );
      })}
    </div>
  );
}

/** Says which crown is which; `note` follows on the same line. */
export function GenderLegend({ note }: { note?: string }) {
  return (
    <p className="text-muted flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
      {GENDERS_IN_ORDER.map((gender) => (
        <span key={gender} className="inline-flex items-center gap-1">
          <CrownIcon gender={gender} className="size-4" />
          {GENDER_LABEL[gender]}
        </span>
      ))}
      {note && <span>{note}</span>}
    </p>
  );
}

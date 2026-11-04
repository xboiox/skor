"use client";

import { Segmented } from "@/components/ui/segmented";
import { Stepper } from "@/components/ui/stepper";
import { MAX_COURTS, MIN_COURTS } from "@/lib/validation/tournament";
import type { FormState } from "./form-state";
import { ScoringFields } from "./scoring-fields";

interface FormatStepProps {
  state: FormState;
  errors: Record<string, string>;
  onChange: (patch: Partial<FormState>) => void;
}

export function FormatStep({ state, errors, onChange }: FormatStepProps) {
  return (
    <div className="flex flex-col gap-6">
      <Segmented
        label="Match type"
        value={state.matchType}
        onChange={(matchType) => onChange({ matchType })}
        options={[
          { value: "americano", label: "Americano", hint: "Rotate partners" },
          { value: "mexicano", label: "Mexicano", hint: "Pair by standings" },
        ]}
      />

      <Stepper
        label="Courts"
        value={state.courts}
        min={MIN_COURTS}
        max={MAX_COURTS}
        onChange={(courts) => onChange({ courts })}
      />

      <ScoringFields state={state} errors={errors} onChange={onChange} />
    </div>
  );
}

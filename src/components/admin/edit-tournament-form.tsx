"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { DetailsFields } from "@/components/tournament-form/details-fields";
import { toScoringInput, type ScoringFormState } from "@/components/tournament-form/form-state";
import { ScoringFields } from "@/components/tournament-form/scoring-fields";
import { FieldError } from "@/components/ui/field-error";
import { Stepper } from "@/components/ui/stepper";
import { PRIMARY_BUTTON_CLASS } from "@/components/ui/styles";
import { useHydrated } from "@/hooks/use-hydrated";
import { MAX_COURTS, MIN_COURTS, settingsSchema } from "@/lib/validation/tournament";
import type { TournamentBoard } from "@/server/tournaments/board";
import type { SettingsResult } from "@/server/tournaments/settings";
import { ChangeFooter } from "./change-footer";
import { SchedulePreviewCard } from "./schedule-preview";
import { useScheduleChange } from "./use-schedule-change";

interface EditTournamentFormProps {
  board: TournamentBoard;
}

type EditState = ScoringFormState & {
  readonly name: string;
  readonly date: string;
  readonly courts: number;
};

const PLAYERS_PER_COURT = 4;

function initialState(board: TournamentBoard): EditState {
  const { name, date, courts } = board.tournament;
  const scoring = board.scoring;
  return {
    name,
    date,
    courts,
    scoringType: scoring.type,
    totalPoints: scoring.type === "rally" ? scoring.totalPoints : 24,
    tennisMode: scoring.type === "tennis" ? scoring.mode : "first_to",
    tennisGames: scoring.type === "tennis" ? scoring.games : 6,
    deuce: scoring.type === "tennis" ? scoring.deuce : "golden_point",
  };
}

/** Field errors keyed by path ("name", "scoring.games"), first message per field. */
function fieldErrors(input: unknown): Record<string, string> {
  const result = settingsSchema.safeParse(input);
  if (result.success) return {};
  return result.error.issues.reduce<Record<string, string>>((errors, issue) => {
    const key = issue.path.join(".");
    return key in errors ? errors : { ...errors, [key]: issue.message };
  }, {});
}

/** Edit tournament: name, date, scoring and courts. Americano courts go through a schedule preview. */
export function EditTournamentForm({ board }: EditTournamentFormProps) {
  const router = useRouter();
  const isHydrated = useHydrated();
  const { id, slug, matchType, courts: currentCourts } = board.tournament;
  const change = useScheduleChange<SettingsResult>(`/api/tournaments/${id}/settings`);
  const [state, setState] = useState(() => initialState(board));

  const active = board.players.filter((p) => p.status === "active").length;
  const maxCourts = Math.max(
    MIN_COURTS,
    Math.min(MAX_COURTS, Math.floor(active / PLAYERS_PER_COURT)),
  );
  const input = {
    name: state.name,
    date: state.date,
    courts: state.courts,
    scoring: toScoringInput(state),
  };
  const errors = fieldErrors(input);
  const isValid = Object.keys(errors).length === 0;
  const isReplan = matchType === "americano" && state.courts !== currentCourts;

  function update(patch: Partial<EditState>) {
    setState((current) => ({ ...current, ...patch }));
    change.reset();
  }

  async function save() {
    if (await change.confirm(input)) {
      router.push(`/t/${slug}/admin`);
      router.refresh();
    }
  }

  const preview = change.preview;
  return (
    <div className="flex flex-col gap-6">
      <DetailsFields state={state} errors={errors} onChange={update} />

      <div className="flex flex-col gap-1.5">
        <Stepper
          label="Courts"
          value={state.courts}
          min={MIN_COURTS}
          max={maxCourts}
          onChange={(courts) => update({ courts })}
        />
        <span className="text-muted text-sm">
          {matchType === "americano"
            ? "Rounds that haven't started are drawn again for the new number of courts."
            : "Applies from the next round."}
        </span>
      </div>

      <div className="flex flex-col gap-6">
        <ScoringFields state={state} errors={errors} onChange={update} />
        <span className="text-muted -mt-4 text-sm">
          A new scoring format applies to matches that haven&apos;t started.
        </span>
      </div>

      <FieldError message={change.error ?? undefined} />

      {preview?.schedule && (
        <SchedulePreviewCard
          summary={`${state.courts} ${state.courts === 1 ? "court" : "courts"} from round ${preview.schedule.fromRound}.`}
          schedule={preview.schedule}
        />
      )}

      {isReplan ? (
        <ChangeFooter
          isHydrated={isHydrated}
          busy={change.busy}
          hasPreview={preview !== null}
          canShuffle={(preview?.schedule?.rounds.length ?? 0) > 0}
          canPreview={isValid}
          onPreview={() => change.requestPreview(input)}
          onBack={change.reset}
          onConfirm={save}
        />
      ) : (
        <div className="pb-safe border-border bg-background/95 sticky bottom-0 -mx-4 border-t px-4 pt-3 backdrop-blur">
          <button
            type="button"
            disabled={!isHydrated || change.isBusy || !isValid}
            onClick={save}
            className={PRIMARY_BUTTON_CLASS}
          >
            {change.busy === "confirm" ? "Saving…" : "Save"}
          </button>
        </div>
      )}
    </div>
  );
}

"use client";

import { useState } from "react";
import { FieldError } from "@/components/ui/field-error";
import { PRIMARY_BUTTON_CLASS, SECONDARY_BUTTON_CLASS } from "@/components/ui/styles";
import { useHydrated } from "@/hooks/use-hydrated";
import type { TournamentBoard } from "@/server/tournaments/board";
import { nextStep } from "./next-step";
import { useHostAction } from "./use-host-action";

export const CONFIRM_TEXT = {
  repeat: "Play every round again with sides swapped (home/away)?",
  end: "End the tournament? Scores can no longer be entered or changed.",
} as const;

type Confirmable = keyof typeof CONFIRM_TEXT;

interface NextStepCardProps {
  board: TournamentBoard;
}

/** Below the last round: Mexicano's "Start round N", or Americano's Repeat / End once every round is done. */
export function NextStepCard({ board }: NextStepCardProps) {
  const isHydrated = useHydrated();
  const { run, error, busyKey, isBusy } = useHostAction();
  const [confirming, setConfirming] = useState<Confirmable | null>(null);
  const step = nextStep(board.tournament, board.rounds);
  if (!step) return null;

  const base = `/api/tournaments/${board.tournament.id}`;
  const disabled = !isHydrated || isBusy;

  if (step.kind === "next_round") {
    return (
      <div className="flex flex-col gap-2">
        <FieldError message={error ?? undefined} />
        <button
          type="button"
          disabled={disabled || !step.isReady}
          onClick={() => run("next", `${base}/rounds/next`, "POST")}
          className={PRIMARY_BUTTON_CLASS}
        >
          {busyKey === "next"
            ? "Creating round…"
            : step.isReady
              ? `Start round ${step.number}`
              : `Approve all of round ${step.lastRound} to continue`}
        </button>
      </div>
    );
  }

  const action: Confirmable = step.kind === "repeat" ? "repeat" : "end";
  return (
    <section className="border-primary bg-surface flex flex-col gap-3 rounded-xl border-2 p-4">
      <p className="font-bold">✓ All {step.rounds} rounds are done.</p>
      <FieldError message={error ?? undefined} />
      {confirming ? (
        <>
          <p className="font-semibold">{CONFIRM_TEXT[confirming]}</p>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setConfirming(null)}
              className={`${SECONDARY_BUTTON_CLASS} w-28`}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={async () => {
                if (await run(confirming, `${base}/${confirming}`, "POST")) setConfirming(null);
              }}
              className={PRIMARY_BUTTON_CLASS}
            >
              {busyKey === confirming ? "Working…" : "Yes"}
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="text-muted">
            {step.kind === "repeat"
              ? "Play every round again with sides swapped?"
              : "End the tournament to make the results final."}
          </p>
          <button
            type="button"
            disabled={disabled}
            onClick={() => setConfirming(action)}
            className={PRIMARY_BUTTON_CLASS}
          >
            {step.kind === "repeat" ? "Repeat (home/away)" : "End tournament"}
          </button>
        </>
      )}
    </section>
  );
}

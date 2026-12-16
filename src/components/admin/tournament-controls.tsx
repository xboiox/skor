"use client";

import Link from "next/link";
import { useState } from "react";
import { FieldError } from "@/components/ui/field-error";
import { PRIMARY_BUTTON_CLASS, SECONDARY_BUTTON_CLASS } from "@/components/ui/styles";
import { useHydrated } from "@/hooks/use-hydrated";
import type { TournamentBoard } from "@/server/tournaments/board";
import { CONFIRM_TEXT } from "./next-step-card";
import { useHostAction } from "./use-host-action";

interface TournamentControlsProps {
  board: TournamentBoard;
}

export function TournamentControls({ board }: TournamentControlsProps) {
  const isHydrated = useHydrated();
  const { run, error, busyKey, isBusy } = useHostAction();
  const [isConfirmingEnd, setIsConfirmingEnd] = useState(false);
  const { id, slug, matchType, status } = board.tournament;

  if (status !== "active") return null;

  const disabled = !isHydrated || isBusy;
  const hasUpcoming = board.rounds.some((r) => r.matches.every((m) => m.status === "scheduled"));

  async function end() {
    if (await run("end", `/api/tournaments/${id}/end`, "POST")) setIsConfirmingEnd(false);
  }

  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-bold">Manage</h2>
      <FieldError message={error ?? undefined} />

      <div className="grid grid-cols-2 gap-3">
        <Link href={`/t/${slug}/admin/players`} className={`${SECONDARY_BUTTON_CLASS} text-base`}>
          Edit players
        </Link>
        {matchType === "americano" && hasUpcoming && (
          <Link href={`/t/${slug}/admin/shuffle`} className={`${SECONDARY_BUTTON_CLASS} text-base`}>
            Shuffle next rounds
          </Link>
        )}
        <Link href={`/t/${slug}/admin/edit`} className={`${SECONDARY_BUTTON_CLASS} text-base`}>
          Edit tournament
        </Link>
        <button
          type="button"
          disabled={disabled || isConfirmingEnd}
          onClick={() => setIsConfirmingEnd(true)}
          className={`${SECONDARY_BUTTON_CLASS} text-danger text-base`}
        >
          End tournament
        </button>
      </div>

      {isConfirmingEnd && (
        <div className="border-danger bg-surface flex flex-col gap-3 rounded-xl border-2 p-4">
          <p className="font-semibold">{CONFIRM_TEXT.end}</p>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setIsConfirmingEnd(false)}
              className={`${SECONDARY_BUTTON_CLASS} w-28`}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={end}
              className={PRIMARY_BUTTON_CLASS}
            >
              {busyKey === "end" ? "Working…" : "Yes"}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

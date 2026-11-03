"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { FieldError } from "@/components/ui/field-error";
import { INPUT_CLASS } from "@/components/ui/styles";
import { useHydrated } from "@/hooks/use-hydrated";
import type { TournamentBoard } from "@/server/tournaments/board";
import type { SchedulePreview } from "@/server/tournaments/schedule-plan";
import { ChangeFooter } from "./change-footer";
import { PlayerChoice } from "./player-choice";
import { SchedulePreviewCard } from "./schedule-preview";
import { useScheduleChange } from "./use-schedule-change";

export type RosterAction = "add" | "remove" | "shuffle";

interface RosterChangeFormProps {
  board: TournamentBoard;
  action: RosterAction;
}

type RosterResult = { fromRound: number; schedule: SchedulePreview | null };

export function RosterChangeForm({ board, action }: RosterChangeFormProps) {
  const router = useRouter();
  const isHydrated = useHydrated();
  const { id, slug, matchType } = board.tournament;
  const change = useScheduleChange<RosterResult>(`/api/tournaments/${id}/roster`);
  const [name, setName] = useState("");
  const [playerId, setPlayerId] = useState<string | null>(null);
  const active = board.players.filter((p) => p.status === "active");
  const leaving = active.find((p) => p.id === playerId)?.name ?? "";

  const body =
    action === "add"
      ? { action, name }
      : action === "remove"
        ? { action, playerId: playerId ?? "" }
        : { action };
  const canPreview =
    action === "shuffle" || (action === "add" ? name.trim() !== "" : playerId !== null);

  async function confirm() {
    if (await change.confirm(body)) {
      router.push(`/t/${slug}/admin`);
      router.refresh();
    }
  }

  const preview = change.preview;
  return (
    <div className="flex flex-col gap-6">
      {action === "add" && (
        <label className="flex flex-col gap-1.5">
          <span className="font-semibold">New player&apos;s name</span>
          <input
            value={name}
            maxLength={50}
            autoComplete="off"
            onChange={(e) => {
              setName(e.currentTarget.value);
              change.reset();
            }}
            className={INPUT_CLASS}
          />
          <span className="text-muted text-sm">
            They join from the next round that hasn&apos;t started. Playing fewer matches than the
            others is expected.
          </span>
        </label>
      )}

      {action === "remove" && (
        <PlayerChoice
          label="Who is leaving?"
          players={active}
          value={playerId}
          onChange={(value) => {
            setPlayerId(value);
            change.reset();
          }}
        />
      )}

      {action === "shuffle" && (
        <p className="text-muted">
          Every round that hasn&apos;t started is drawn again. Results so far and rounds in play
          stay as they are, and sitting out stays fair.
        </p>
      )}

      <FieldError message={change.error ?? undefined} />

      {preview && (
        <SchedulePreviewCard
          summary={summaryOf(action, preview, name.trim(), leaving)}
          note={action === "remove" ? "Their points so far still count." : undefined}
          schedule={preview.schedule}
          highlight={action === "add" ? [name.trim()] : []}
        />
      )}

      <ChangeFooter
        isHydrated={isHydrated}
        busy={change.busy}
        hasPreview={preview !== null}
        canShuffle={matchType === "americano" && (preview?.schedule?.rounds.length ?? 0) > 0}
        canPreview={canPreview}
        previewLabel={action === "shuffle" ? "Shuffle" : "Preview change"}
        onPreview={() => change.requestPreview(body)}
        onBack={change.reset}
        onConfirm={confirm}
      />
    </div>
  );
}

function summaryOf(
  action: RosterAction,
  preview: RosterResult,
  name: string,
  leaving: string,
): string {
  const from = `round ${preview.fromRound}`;
  if (action === "add") return `${name} joins from ${from}.`;
  if (action === "remove") return `${leaving} leaves from ${from}.`;
  return preview.schedule && preview.schedule.rounds.length > 0
    ? `New draw from ${from}.`
    : "There are no upcoming rounds to shuffle.";
}

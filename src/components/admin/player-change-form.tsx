"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { FieldError } from "@/components/ui/field-error";
import { Segmented } from "@/components/ui/segmented";
import { useHydrated } from "@/hooks/use-hydrated";
import type { TournamentBoard } from "@/server/tournaments/board";
import type { SchedulePreview } from "@/server/tournaments/schedule-plan";
import { ChangeFooter } from "./change-footer";
import { removeBlockedRound, roundInfosOf } from "./edit-players";
import {
  LeavesTheEvent,
  MissesOneRound,
  type SubstituteSource,
  type Taker,
} from "./player-change-fields";
import { byeCandidates, roundOptions } from "./replace-options";
import { SchedulePreviewCard } from "./schedule-preview";
import { useScheduleChange } from "./use-schedule-change";

interface PlayerChangeFormProps {
  board: TournamentBoard;
  player: { id: string; name: string };
  /** Preselected round, from "Change player" on a round. */
  initialRound: number | null;
  doneHref: string;
}

type Mode = "one_round" | "leaves";
type SubstitutionResult = {
  inPlayer: { name: string };
  affected: { round: number; court: number }[];
  schedule: SchedulePreview | null;
};
type RosterResult = { fromRound: number; schedule: SchedulePreview | null };

/** One player's page in Edit players (docs/UI_GUIDELINES.md §5.10). */
export function PlayerChangeForm({ board, player, initialRound, doneHref }: PlayerChangeFormProps) {
  const router = useRouter();
  const isHydrated = useHydrated();
  const { id, matchType } = board.tournament;
  const [mode, setMode] = useState<Mode>("one_round");
  const [round, setRound] = useState<number | null>(initialRound);
  const [source, setSource] = useState<SubstituteSource>("new_player");
  const [taker, setTaker] = useState<Taker>("new_player");
  const [name, setName] = useState("");
  const [byeId, setByeId] = useState<string | null>(null);
  const substitution = useScheduleChange<SubstitutionResult>(
    `/api/tournaments/${id}/substitutions`,
  );
  const roster = useScheduleChange<RosterResult>(`/api/tournaments/${id}/roster`);

  const rounds = roundInfosOf(board);
  const type = mode === "one_round" ? "temporary" : "permanent";
  const options = roundOptions({ rounds, outPlayerId: player.id, type, matchType });
  const fromRound = round !== null && options.includes(round) ? round : (options[0] ?? null);
  const candidates = fromRound !== null ? byeCandidates(rounds, fromRound, board.players) : [];
  const blockedRound = removeBlockedRound(rounds, player.id, matchType);
  const isRemove = mode === "leaves" && taker === "nobody";
  const change = isRemove ? roster : substitution;

  const effectiveSource = mode === "leaves" ? "new_player" : source;
  const request: object | null = isRemove
    ? blockedRound === null
      ? { action: "remove", playerId: player.id }
      : null
    : fromRound !== null
      ? {
          type,
          fromRound,
          outPlayerId: player.id,
          substitute:
            effectiveSource === "new_player"
              ? { source: "new_player", name }
              : { source: "bye_player", playerId: byeId ?? "" },
        }
      : null;

  /** Any edit drops the preview, so Confirm always saves what was last previewed. */
  function edit<T>(setter: (value: T) => void) {
    return (value: T) => {
      setter(value);
      substitution.reset();
      roster.reset();
    };
  }

  async function confirm() {
    if (request && (await change.confirm(request))) {
      router.push(doneHref);
      router.refresh();
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <Segmented
        label={`What happens to ${player.name}?`}
        value={mode}
        onChange={edit(setMode)}
        options={[
          { value: "one_round", label: "Misses one round", hint: "Back after that" },
          { value: "leaves", label: "Leaves the event", hint: "Points still count" },
        ]}
      />

      {mode === "one_round" ? (
        <MissesOneRound
          options={options}
          round={fromRound}
          source={source}
          name={name}
          byeId={byeId}
          candidates={candidates}
          onRound={edit(setRound)}
          onSource={edit(setSource)}
          onName={edit(setName)}
          onBye={edit(setByeId)}
        />
      ) : (
        <LeavesTheEvent
          playerName={player.name}
          taker={taker}
          options={options}
          round={fromRound}
          name={name}
          blockedRound={blockedRound}
          onTaker={edit(setTaker)}
          onRound={edit(setRound)}
          onName={edit(setName)}
        />
      )}

      <FieldError message={change.error ?? undefined} />

      {substitution.preview && !isRemove && (
        <SchedulePreviewCard
          summary={substitutionSummary(substitution.preview)}
          note={mode === "leaves" ? `${player.name} keeps the points already scored.` : undefined}
          schedule={substitution.preview.schedule}
          highlight={[substitution.preview.inPlayer.name]}
        />
      )}
      {roster.preview && isRemove && (
        <SchedulePreviewCard
          summary={`${player.name} leaves from round ${roster.preview.fromRound}.`}
          note="Their points so far still count."
          schedule={roster.preview.schedule}
        />
      )}

      <ChangeFooter
        isHydrated={isHydrated}
        busy={change.busy}
        hasPreview={change.preview !== null}
        canShuffle={(change.preview?.schedule?.rounds.length ?? 0) > 0}
        canPreview={request !== null}
        onPreview={() => request && change.requestPreview(request)}
        onBack={change.reset}
        onConfirm={confirm}
      />
    </div>
  );
}

function substitutionSummary(preview: SubstitutionResult): string {
  const { inPlayer, affected } = preview;
  if (affected.length === 0)
    return `${inPlayer.name} will play from the next round that is created.`;
  return `${inPlayer.name} will play ${affected.map((a) => `round ${a.round} (court ${a.court})`).join(", ")}.`;
}

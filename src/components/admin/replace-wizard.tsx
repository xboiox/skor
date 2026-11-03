"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { FieldError } from "@/components/ui/field-error";
import { Segmented } from "@/components/ui/segmented";
import { INPUT_CLASS } from "@/components/ui/styles";
import { useHydrated } from "@/hooks/use-hydrated";
import type { TournamentBoard } from "@/server/tournaments/board";
import type { SchedulePreview } from "@/server/tournaments/schedule-plan";
import { ChangeFooter } from "./change-footer";
import { PlayerChoice } from "./player-choice";
import { byeCandidates, playersInRound, roundOptions } from "./replace-options";
import { SchedulePreviewCard } from "./schedule-preview";
import { useScheduleChange } from "./use-schedule-change";

interface ReplaceWizardProps {
  board: TournamentBoard;
  /** Preselected round, from "Change player" on a round. */
  initialRound: number | null;
}

type Preview = {
  inPlayer: { name: string };
  affected: { round: number; court: number }[];
  schedule: SchedulePreview | null;
};

export function ReplaceWizard({ board, initialRound }: ReplaceWizardProps) {
  const router = useRouter();
  const isHydrated = useHydrated();
  const { id, slug, matchType } = board.tournament;
  const active = board.players.filter((p) => p.status === "active");
  const rounds = board.rounds.map((r) => ({
    number: r.number,
    status: r.status,
    byes: r.byes,
    matches: r.matches.map((m) => ({ status: m.status, players: [...m.teamA, ...m.teamB] })),
  }));

  const [outId, setOutId] = useState<string | null>(null);
  const [type, setType] = useState<"temporary" | "permanent">("temporary");
  const [round, setRound] = useState<number | null>(initialRound);
  const [source, setSource] = useState<"new_player" | "bye_player">("new_player");
  const [name, setName] = useState("");
  const [byeId, setByeId] = useState<string | null>(null);
  const change = useScheduleChange<Preview>(`/api/tournaments/${id}/substitutions`);
  const { preview, reset } = change;
  // From "Change player" on a round: only that round's players.
  const inRound = initialRound !== null ? playersInRound(rounds, initialRound, board.players) : [];
  const choices = inRound.length > 0 ? inRound : active;

  const options = outId ? roundOptions({ rounds, outPlayerId: outId, type, matchType }) : [];
  const fromRound = round !== null && options.includes(round) ? round : (options[0] ?? null);
  const candidates = fromRound !== null ? byeCandidates(rounds, fromRound, board.players) : [];
  const effectiveSource = type === "permanent" ? "new_player" : source;
  const request =
    outId && fromRound !== null
      ? {
          type,
          fromRound,
          outPlayerId: outId,
          substitute:
            effectiveSource === "new_player"
              ? { source: "new_player" as const, name }
              : { source: "bye_player" as const, playerId: byeId ?? "" },
        }
      : null;

  async function confirm() {
    if (request && (await change.confirm(request))) {
      router.push(`/t/${slug}/admin`);
      router.refresh();
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PlayerChoice
        label={
          inRound.length > 0 ? `1. Who can't play in round ${initialRound}?` : "1. Who can't play?"
        }
        players={choices}
        value={outId}
        onChange={(value) => {
          setOutId(value);
          reset();
        }}
      />

      {outId && (
        <>
          <Segmented
            label="2. For how long?"
            value={type}
            onChange={(value) => {
              setType(value);
              reset();
            }}
            options={[
              { value: "temporary", label: "One round", hint: "Back after that" },
              { value: "permanent", label: "Rest of event", hint: "Withdraws" },
            ]}
          />

          {options.length === 0 ? (
            <p className="border-border bg-surface text-muted rounded-xl border p-4">
              {type === "temporary"
                ? "This player has no upcoming match that hasn't started. Edit the score of a running match instead."
                : "There are no rounds left to replace this player in."}
            </p>
          ) : (
            <>
              <Segmented
                label={type === "temporary" ? "3. Which round?" : "3. Starting from round"}
                value={fromRound ?? options[0]!}
                onChange={(value) => {
                  setRound(value);
                  reset();
                }}
                options={options.map((n) => ({ value: n, label: String(n) }))}
              />

              {type === "temporary" && (
                <Segmented
                  label="4. Who plays instead?"
                  value={source}
                  onChange={(value) => {
                    setSource(value);
                    reset();
                  }}
                  options={[
                    { value: "new_player", label: "New player" },
                    { value: "bye_player", label: "Someone sitting out" },
                  ]}
                />
              )}

              {effectiveSource === "new_player" ? (
                <label className="flex flex-col gap-1.5">
                  <span className="font-semibold">
                    {type === "permanent" ? "4. New player's name" : "Name"}
                  </span>
                  <input
                    value={name}
                    onChange={(e) => {
                      setName(e.currentTarget.value);
                      reset();
                    }}
                    autoComplete="off"
                    className={INPUT_CLASS}
                  />
                </label>
              ) : candidates.length === 0 ? (
                <p className="text-muted">Nobody is sitting out in round {fromRound}.</p>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  {candidates.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      aria-pressed={byeId === p.id}
                      onClick={() => {
                        setByeId(p.id);
                        reset();
                      }}
                      className={`min-h-12 rounded-xl border px-3 font-bold ${
                        byeId === p.id
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-surface"
                      }`}
                    >
                      {p.name}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </>
      )}

      <FieldError message={change.error ?? undefined} />

      {preview && (
        <SchedulePreviewCard
          summary={summaryOf(preview)}
          note={
            type === "permanent"
              ? "The player who left keeps the points they already scored."
              : undefined
          }
          schedule={preview.schedule}
          highlight={[preview.inPlayer.name]}
        />
      )}

      <ChangeFooter
        isHydrated={isHydrated}
        busy={change.busy}
        hasPreview={preview !== null}
        canShuffle={(preview?.schedule?.rounds.length ?? 0) > 0}
        canPreview={request !== null}
        onPreview={() => request && change.requestPreview(request)}
        onBack={reset}
        onConfirm={confirm}
      />
    </div>
  );
}

function summaryOf(preview: Preview): string {
  const { inPlayer, affected } = preview;
  if (affected.length === 0)
    return `${inPlayer.name} will play from the next round that is created.`;
  return `${inPlayer.name} will play ${affected.map((a) => `round ${a.round} (court ${a.court})`).join(", ")}.`;
}

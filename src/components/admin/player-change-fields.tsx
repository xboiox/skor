"use client";

import { Segmented } from "@/components/ui/segmented";
import { INPUT_CLASS } from "@/components/ui/styles";

export type SubstituteSource = "new_player" | "bye_player";
export type Taker = "new_player" | "nobody";

export function NameField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="font-semibold">New player&apos;s name</span>
      <input
        value={value}
        maxLength={50}
        autoComplete="off"
        onChange={(e) => onChange(e.currentTarget.value)}
        className={INPUT_CLASS}
      />
    </label>
  );
}

export function RoundField({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly number[];
  value: number;
  onChange: (round: number) => void;
}) {
  return (
    <Segmented
      label={label}
      value={value}
      onChange={onChange}
      options={options.map((n) => ({ value: n, label: String(n) }))}
    />
  );
}

interface MissesOneRoundProps {
  options: readonly number[];
  round: number | null;
  source: SubstituteSource;
  name: string;
  byeId: string | null;
  candidates: readonly { id: string; name: string }[];
  onRound: (round: number) => void;
  onSource: (source: SubstituteSource) => void;
  onName: (name: string) => void;
  onBye: (id: string) => void;
}

/** "Misses one round": which round, then a new player or someone sitting out that round. */
export function MissesOneRound(props: MissesOneRoundProps) {
  const { options, round, source, candidates } = props;
  if (options.length === 0 || round === null) {
    return (
      <p className="border-border bg-surface text-muted rounded-xl border p-4">
        This player has no upcoming match that hasn&apos;t started. Edit the score of a running
        match instead.
      </p>
    );
  }
  return (
    <>
      <RoundField label="Which round?" options={options} value={round} onChange={props.onRound} />
      <Segmented
        label="Who plays instead?"
        value={source}
        onChange={props.onSource}
        options={[
          { value: "new_player", label: "New player" },
          { value: "bye_player", label: "Someone sitting out" },
        ]}
      />
      {source === "new_player" ? (
        <NameField value={props.name} onChange={props.onName} />
      ) : candidates.length === 0 ? (
        <p className="text-muted">Nobody is sitting out in round {round}.</p>
      ) : (
        <section className="flex flex-col gap-2">
          <h2 className="font-semibold">Sitting out in round {round}</h2>
          <div className="grid grid-cols-2 gap-2">
            {candidates.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={props.byeId === p.id}
                onClick={() => props.onBye(p.id)}
                className={`min-h-12 rounded-xl border px-3 font-bold ${
                  props.byeId === p.id
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-surface"
                }`}
              >
                {p.name}
              </button>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

interface LeavesTheEventProps {
  playerName: string;
  taker: Taker;
  options: readonly number[];
  round: number | null;
  name: string;
  /** A round they still have to play that a reshuffle cannot redo: "Nobody" is unavailable. */
  blockedRound: number | null;
  onTaker: (taker: Taker) => void;
  onRound: (round: number) => void;
  onName: (name: string) => void;
}

/** "Leaves the event": a new player takes over (permanent replace) or nobody (remove). */
export function LeavesTheEvent(props: LeavesTheEventProps) {
  const { taker, options, round, blockedRound } = props;
  return (
    <>
      <Segmented
        label="Who takes their place?"
        value={taker}
        onChange={props.onTaker}
        options={[
          { value: "new_player", label: "New player", hint: "Takes over their games" },
          {
            value: "nobody",
            label: "Nobody",
            hint: "Reshuffle the rest",
            isDisabled: blockedRound !== null,
          },
        ]}
      />
      {blockedRound !== null && (
        <p className="text-muted text-sm">
          Nobody: score or replace their round {blockedRound} match first.
        </p>
      )}
      {taker === "new_player" && options.length > 0 && round !== null && (
        <>
          <RoundField
            label="Starting from round"
            options={options}
            value={round}
            onChange={props.onRound}
          />
          <NameField value={props.name} onChange={props.onName} />
        </>
      )}
      {taker === "new_player" && options.length === 0 && (
        <p className="border-border bg-surface text-muted rounded-xl border p-4">
          There are no rounds left to replace this player in.
        </p>
      )}
      <p className="text-muted text-sm">{props.playerName}&apos;s points so far still count.</p>
    </>
  );
}

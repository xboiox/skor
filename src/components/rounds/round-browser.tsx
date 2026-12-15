"use client";

import { useId, useState, type ReactNode } from "react";
import type { BoardRound } from "@/server/tournaments/board";
import {
  defaultRoundId,
  roundAriaLabel,
  roundBadge,
  roundHasPlayer,
  roundPhase,
  type RoundBadge,
  type RoundPhase,
} from "./round-tabs";

interface RoundBrowserProps {
  rounds: readonly BoardRound[];
  /** Underlines the rounds this player plays in; null hides the mark (admin, viewers). */
  meId: string | null;
  /** Content per round id; only the selected round's is shown. */
  panels: Readonly<Record<string, ReactNode>>;
}

/** Round number buttons with status marks, then the chosen round (docs/UI_GUIDELINES.md §5.9). */
export function RoundBrowser({ rounds, meId, panels }: RoundBrowserProps) {
  const panelId = useId();
  // Until the user picks a round, follow the round in play as the tournament moves on.
  const [pickedId, setPickedId] = useState<string | null>(null);
  const isPickedKnown = pickedId !== null && rounds.some((r) => r.id === pickedId);
  const selectedId = isPickedKnown ? pickedId : defaultRoundId(rounds);
  if (rounds.length === 0) return null;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3">
        <div role="group" aria-label="Rounds" className="grid grid-cols-6 gap-x-2 gap-y-2.5 pt-1.5">
          {rounds.map((round) => (
            <RoundButton
              key={round.id}
              number={round.number}
              phase={roundPhase(round)}
              badge={roundBadge(round)}
              isMine={roundHasPlayer(round, meId)}
              isSelected={round.id === selectedId}
              panelId={panelId}
              onSelect={() => setPickedId(round.id)}
            />
          ))}
        </div>
        <Legend showMine={meId !== null} />
      </div>
      <div id={panelId}>{selectedId !== null && panels[selectedId]}</div>
    </div>
  );
}

const PHASE_CLASS: Record<RoundPhase, string> = {
  finished: "bg-surface border-border text-foreground border",
  now: "bg-surface border-foreground text-foreground border-2",
  upcoming: "border-muted/50 text-muted border border-dashed",
};
const SELECTED_CLASS = "bg-primary border-primary text-primary-foreground border-2";

interface RoundButtonProps {
  number: number;
  phase: RoundPhase;
  badge: RoundBadge | null;
  isMine: boolean;
  isSelected: boolean;
  panelId: string;
  onSelect: () => void;
}

function RoundButton({
  number,
  phase,
  badge,
  isMine,
  isSelected,
  panelId,
  onSelect,
}: RoundButtonProps) {
  const mineClass = isMine
    ? `underline decoration-[3px] underline-offset-4 ${isSelected ? "decoration-accent" : "decoration-primary"}`
    : "";
  return (
    <button
      type="button"
      aria-pressed={isSelected}
      aria-controls={panelId}
      aria-label={roundAriaLabel(number, phase, badge, isMine)}
      onClick={onSelect}
      className={`relative flex min-h-12 items-center justify-center gap-0.5 rounded-xl px-1 text-lg font-extrabold ${isSelected ? SELECTED_CLASS : PHASE_CLASS[phase]}`}
    >
      {phase === "finished" && (
        <CheckIcon
          className={`size-3.5 ${isSelected ? "text-primary-foreground" : "text-success"}`}
        />
      )}
      <span className={`tabular ${mineClass}`}>{number}</span>
      {badge === "needs_score" && (
        <NeedsScoreDot className="absolute -top-1.5 -right-1.5 size-3.5" />
      )}
      {badge === "awaiting_approval" && <ClockBadge className="absolute -top-2 -right-2" />}
    </button>
  );
}

function Legend({ showMine }: { showMine: boolean }) {
  return (
    <ul className="text-muted flex flex-wrap gap-x-3.5 gap-y-1.5 text-[0.8125rem] font-medium">
      <li className="flex items-center gap-1">
        <CheckIcon className="text-success size-3.5" /> Finished
      </li>
      <li className="flex items-center gap-1">
        <NeedsScoreDot className="size-2.5" /> Needs a score
      </li>
      <li className="flex items-center gap-1">
        <ClockIcon className="text-foreground size-3.5" /> Awaiting approval
      </li>
      {showMine && (
        <li className="flex items-center gap-1">
          <span
            aria-hidden="true"
            className="text-foreground decoration-primary font-bold underline decoration-[3px] underline-offset-[3px]"
          >
            4
          </span>
          You play
        </li>
      )}
    </ul>
  );
}

function NeedsScoreDot({ className }: { className: string }) {
  return (
    <span
      aria-hidden="true"
      className={`bg-accent border-foreground block rounded-full border-2 ${className}`}
    />
  );
}

function ClockBadge({ className }: { className: string }) {
  return (
    <span
      aria-hidden="true"
      className={`bg-surface border-foreground text-foreground flex size-5 items-center justify-center rounded-full border-2 ${className}`}
    >
      <ClockIcon className="size-3" />
    </span>
  );
}

function CheckIcon({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className={`shrink-0 ${className}`}>
      <path
        d="M3 8.5l3 3 7-7"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ClockIcon({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className={`shrink-0 ${className}`}>
      <circle cx="8" cy="8" r="6.2" fill="none" stroke="currentColor" strokeWidth="2" />
      <path
        d="M8 4.6V8l2.4 1.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

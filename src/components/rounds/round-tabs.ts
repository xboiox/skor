import type { BoardRound } from "@/server/tournaments/board";
import type { MatchView } from "@/server/matches/view";

/** What follows the round number: "Round 4 · now". */
export type RoundPhase = "finished" | "now" | "upcoming";

/** Corner mark on a running round's button (docs/UI_GUIDELINES.md §5.9). */
export type RoundBadge = "needs_score" | "awaiting_approval";

type RoundLike = Pick<BoardRound, "id" | "status"> & {
  readonly matches: readonly Pick<MatchView, "status" | "teamA" | "teamB">[];
};

const PHASE_OF: Record<BoardRound["status"], RoundPhase> = {
  completed: "finished",
  active: "now",
  pending: "upcoming",
};

const BADGE_LABEL: Record<RoundBadge, string> = {
  needs_score: "needs a score",
  awaiting_approval: "awaiting approval",
};

export function roundPhase(round: Pick<BoardRound, "status">): RoundPhase {
  return PHASE_OF[round.status];
}

/** Only a running round carries a badge: unscored matches first, then pending approvals. */
export function roundBadge(round: RoundLike): RoundBadge | null {
  if (round.status !== "active") return null;
  const statuses = round.matches.map((m) => m.status);
  if (statuses.some((s) => s === "scheduled" || s === "in_progress")) return "needs_score";
  if (statuses.includes("submitted")) return "awaiting_approval";
  return null;
}

/** The round shown first: the one in play, else the next to start, else the last one. */
export function defaultRoundId(
  rounds: readonly Pick<BoardRound, "id" | "status">[],
): string | null {
  const pick =
    rounds.find((r) => r.status === "active") ??
    rounds.find((r) => r.status === "pending") ??
    rounds.at(-1);
  return pick?.id ?? null;
}

export function roundHasPlayer(round: RoundLike, playerId: string | null): boolean {
  if (playerId === null) return false;
  return round.matches.some((m) => [...m.teamA, ...m.teamB].includes(playerId));
}

export function roundAriaLabel(
  number: number,
  phase: RoundPhase,
  badge: RoundBadge | null,
  isMine: boolean,
): string {
  return [
    `Round ${number}`,
    phase,
    ...(badge ? [BADGE_LABEL[badge]] : []),
    ...(isMine ? ["you play"] : []),
  ].join(", ");
}

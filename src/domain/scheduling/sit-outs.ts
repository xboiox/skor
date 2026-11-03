import type { PlannedRound, PlayerId } from "./types";

export type PresentPlayer = {
  readonly id: PlayerId;
  /** null = from round 1. */
  readonly joinedRound: number | null;
};

/**
 * Rounds each player was present for but did not play — a bye, or replaced for that match (A9).
 * Only rounds from the player's `joinedRound` count, so late joiners start at zero.
 */
export function countSitOuts(
  history: readonly PlannedRound[],
  players: readonly PresentPlayer[],
): Map<PlayerId, number> {
  const playing = history.map(
    (round) => new Set(round.matches.flatMap((m) => [...m.teamA, ...m.teamB])),
  );
  return new Map(
    players.map((player) => {
      const since = player.joinedRound ?? 1;
      const count = history.filter(
        (round, i) => round.number >= since && !playing[i]!.has(player.id),
      ).length;
      return [player.id, count];
    }),
  );
}

import { shuffle, type Random } from "./random";
import type { PlayerId } from "./types";

export type ByeScore = (byes: ReadonlySet<PlayerId>) => number;

export type ByeSelectionInput = {
  readonly playerIds: readonly PlayerId[];
  readonly byeCount: number;
  /**
   * Rounds each player sat out since they joined (A9); the fewest sit out first.
   * Late joiners start at zero, so they are not chased to catch up on matches.
   */
  readonly sitOutCounts: ReadonlyMap<PlayerId, number>;
  /** Byes of the previous round; avoided by the default score. */
  readonly previousByes: ReadonlySet<PlayerId>;
  readonly random: Random;
  /**
   * Preference among equally-due players (higher is better). Only breaks ties —
   * it can never make a player who has sat out more sit out before one who has sat out less.
   */
  readonly score?: ByeScore;
};

const MAX_CANDIDATES = 256;

function binomial(n: number, k: number): number {
  let result = 1;
  for (let i = 1; i <= k; i += 1) result = (result * (n - k + i)) / i;
  return Math.round(result);
}

function combinations<T>(items: readonly T[], k: number): T[][] {
  if (k === 0) return [[]];
  if (items.length < k) return [];
  const [head, ...tail] = items as [T, ...T[]];
  return [...combinations(tail, k - 1).map((rest) => [head, ...rest]), ...combinations(tail, k)];
}

/** Every combination when there are few, otherwise random samples. */
function candidateSets<T>(items: readonly T[], k: number, random: Random): T[][] {
  if (binomial(items.length, k) <= MAX_CANDIDATES) return combinations(items, k);
  return Array.from({ length: MAX_CANDIDATES }, () => shuffle(items, random).slice(0, k));
}

export function selectByes(input: ByeSelectionInput): PlayerId[] {
  const { playerIds, byeCount, sitOutCounts, previousByes, random } = input;
  if (byeCount <= 0) return [];
  if (byeCount >= playerIds.length) return [...playerIds];

  const satOut = (id: PlayerId) => sitOutCounts.get(id) ?? 0;
  const mostDueFirst = shuffle(playerIds, random).sort((a, b) => satOut(a) - satOut(b));
  const threshold = satOut(mostDueFirst[byeCount - 1]!);

  const forced = mostDueFirst.filter((id) => satOut(id) < threshold);
  const tied = mostDueFirst.filter((id) => satOut(id) === threshold);
  const needed = byeCount - forced.length;
  if (needed === tied.length) return [...forced, ...tied];

  const score: ByeScore =
    input.score ?? ((set) => -[...set].filter((id) => previousByes.has(id)).length);

  const candidates = [
    // Deterministic default first: those who did not sit out last round.
    [...tied]
      .sort((a, b) => Number(previousByes.has(a)) - Number(previousByes.has(b)))
      .slice(0, needed),
    ...candidateSets(tied, needed, random),
  ];

  let best = candidates[0]!;
  let bestScore = score(new Set([...forced, ...best]));
  for (const candidate of candidates.slice(1)) {
    const candidateScore = score(new Set([...forced, ...candidate]));
    if (candidateScore > bestScore) {
      best = candidate;
      bestScore = candidateScore;
    }
  }
  return [...forced, ...best];
}

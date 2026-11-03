import { failure, success, type Result } from "../result";
import { selectByes, type ByeScore } from "./byes";
import { roundCapacity } from "./capacity";
import { minCostPerfectMatching } from "./matching";
import { PairCounter } from "./pair-counter";
import { createRandom, deriveSeed, type Random } from "./random";
import { countSitOuts, type PresentPlayer } from "./sit-outs";
import type { Leg, Pair, PlannedMatch, PlannedRound, PlayerId, SchedulingError } from "./types";
import { validateRoster } from "./validate";

export type ReplanInput = {
  /** Rounds that stay as they are (every round before `startRound`), any leg. */
  readonly history: readonly PlannedRound[];
  /** Active players in position order. */
  readonly players: readonly PresentPlayer[];
  readonly courts: number;
  readonly seed: number;
  /** Number of the first round to build. */
  readonly startRound: number;
  readonly leg: Leg;
  /** Exactly this many rounds (replace, shuffle) or until every pair has partnered in this leg. */
  readonly rounds: number | "cover";
};

const MAX_ATTEMPTS = 24;
const MIN_ATTEMPTS = 2;
/** Caps total work: fewer attempts when every schedule is long (many byes). */
const ROUND_BUDGET = 400;
const TEAM_SEARCH_BUDGET = 3_000;
const MATCHUP_SEARCH_BUDGET = 1_000;
const BACK_TO_BACK_PENALTY = 0.5;

type Candidate = {
  readonly rounds: readonly PlannedRound[];
  readonly uncoveredPairs: number;
  readonly opponentSpread: number;
};

type Plan = {
  readonly ids: readonly PlayerId[];
  readonly courts: number;
  readonly startRound: number;
  readonly leg: Leg;
  /** Fixed count, or the cap when covering. */
  readonly maxRounds: number;
  readonly isCover: boolean;
  readonly history: readonly PlannedRound[];
  readonly sitOuts: ReadonlyMap<PlayerId, number>;
};

function invalid(message: string): Result<PlannedRound[], SchedulingError> {
  return failure({ code: "INVALID_INPUT", message });
}

/**
 * Builds the rounds from `startRound` on, given what has already been scheduled. Byes are fair
 * by sit-outs since joining (A9); teams avoid repeat partners and spread opponents. Several
 * attempts are built from derived seeds and the best kept, so another seed is a reshuffle.
 */
export function replanAmericano(input: ReplanInput): Result<PlannedRound[], SchedulingError> {
  const ids = input.players.map((p) => p.id);
  const valid = validateRoster(ids, input.courts);
  if (!valid.ok) return valid;
  if (!Number.isInteger(input.startRound) || input.startRound < 1) {
    return invalid("Round number must be 1 or higher.");
  }
  const isCover = input.rounds === "cover";
  if (!isCover && (!Number.isInteger(input.rounds) || (input.rounds as number) < 0)) {
    return invalid("The number of rounds must be 0 or more.");
  }

  const legHistory = input.history.filter((r) => r.leg === input.leg);
  const target = isCover ? coverTarget(ids, input.courts, legHistory) : (input.rounds as number);
  if (target === 0) return success([]);

  const plan: Plan = {
    ids,
    courts: input.courts,
    startRound: input.startRound,
    leg: input.leg,
    maxRounds: isCover ? target * 2 + 4 : target,
    isCover,
    history: legHistory,
    sitOuts: countSitOuts(input.history, input.players),
  };
  const previousByes = lastSitOuts(input.history, ids);
  const attempts = Math.max(
    MIN_ATTEMPTS,
    Math.min(MAX_ATTEMPTS, Math.floor(ROUND_BUDGET / target)),
  );

  let best: Candidate | null = null;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const random = createRandom(deriveSeed(input.seed, attempt));
    const candidate = buildRounds(plan, previousByes, random);
    if (!best || isBetter(candidate, best)) best = candidate;
    if (isCover && best.uncoveredPairs === 0 && best.rounds.length <= target) break;
  }
  return success([...best!.rounds]);
}

/** Lower bound on the rounds needed to cover the pairs not yet partnered in this leg. */
function coverTarget(
  ids: readonly PlayerId[],
  courts: number,
  legHistory: readonly PlannedRound[],
): number {
  const partners = countersFrom(ids, legHistory).partners;
  const uncovered = countUncovered(ids, partners);
  const { playing } = roundCapacity(ids.length, courts);
  return Math.ceil(uncovered / (playing / 2));
}

function isBetter(a: Candidate, b: Candidate): boolean {
  if (a.uncoveredPairs !== b.uncoveredPairs) return a.uncoveredPairs < b.uncoveredPairs;
  if (a.rounds.length !== b.rounds.length) return a.rounds.length < b.rounds.length;
  return a.opponentSpread < b.opponentSpread;
}

/** Partner and opponent counts among the given players; others in the history are skipped. */
function countersFrom(ids: readonly PlayerId[], history: readonly PlannedRound[]) {
  const known = new Set(ids);
  const partners = new PairCounter(ids);
  const opponents = new PairCounter(ids);
  for (const { teamA, teamB } of history.flatMap((r) => r.matches)) {
    for (const [a, b] of [teamA, teamB]) if (known.has(a) && known.has(b)) partners.add(a, b);
    for (const a of teamA) {
      for (const b of teamB) if (known.has(a) && known.has(b)) opponents.add(a, b);
    }
  }
  return { partners, opponents };
}

function countUncovered(ids: readonly PlayerId[], partners: PairCounter): number {
  let uncovered = 0;
  for (let i = 0; i < ids.length; i += 1) {
    for (let j = i + 1; j < ids.length; j += 1) {
      if (partners.get(ids[i]!, ids[j]!) === 0) uncovered += 1;
    }
  }
  return uncovered;
}

/** Players who did not play in the last kept round (byes or replaced). */
function lastSitOuts(history: readonly PlannedRound[], ids: readonly PlayerId[]): Set<PlayerId> {
  const last = history.at(-1);
  if (!last) return new Set();
  const playing = new Set(last.matches.flatMap((m) => [...m.teamA, ...m.teamB]));
  return new Set(ids.filter((id) => !playing.has(id)));
}

function buildRounds(plan: Plan, startByes: ReadonlySet<PlayerId>, random: Random): Candidate {
  const { ids, courts } = plan;
  const capacity = roundCapacity(ids.length, courts);
  const { partners, opponents } = countersFrom(ids, plan.history);
  const sitOuts = new Map(plan.sitOuts);
  let uncoveredPairs = countUncovered(ids, partners);
  let previousByes: ReadonlySet<PlayerId> = startByes;
  const rounds: PlannedRound[] = [];

  const isDone = () => rounds.length >= plan.maxRounds || (plan.isCover && uncoveredPairs === 0);
  while (!isDone()) {
    const byes = selectByes({
      playerIds: ids,
      byeCount: capacity.byes,
      sitOutCounts: sitOuts,
      previousByes,
      random,
      score: coverageScore(ids, partners, previousByes),
    });
    const byeSet = new Set(byes);
    const active = ids.filter((id) => !byeSet.has(id));

    const teams = minCostPerfectMatching(
      active,
      (a, b) => partners.get(a, b),
      random,
      TEAM_SEARCH_BUDGET,
    );
    const matchups = minCostPerfectMatching(
      teams,
      (x, y) => opponentCost(opponents, x, y),
      random,
      MATCHUP_SEARCH_BUDGET,
    );

    const matches: PlannedMatch[] = matchups.map(([teamA, teamB], i) => ({
      court: i + 1,
      teamA,
      teamB,
    }));
    for (const { teamA, teamB } of matches) {
      for (const [a, b] of [teamA, teamB]) {
        if (partners.add(a, b) === 1) uncoveredPairs -= 1;
      }
      for (const a of teamA) for (const b of teamB) opponents.add(a, b);
    }
    for (const id of byes) sitOuts.set(id, (sitOuts.get(id) ?? 0) + 1);

    rounds.push({ number: plan.startRound + rounds.length, leg: plan.leg, matches, byes });
    previousByes = byeSet;
  }

  return { rounds, uncoveredPairs, opponentSpread: opponents.spread() };
}

/**
 * Prefers bye sets that leave the most not-yet-partnered pairs among the players on court:
 * uncovered(active) = uncovered(all) − Σ uncoveredDegree(bye) + uncovered(within byes).
 * Back-to-back byes are a soft penalty only, so two halves never lock into alternating.
 */
function coverageScore(
  playerIds: readonly PlayerId[],
  partners: PairCounter,
  previousByes: ReadonlySet<PlayerId>,
): ByeScore {
  const degree = new Map<PlayerId, number>(
    playerIds.map((a) => [a, playerIds.filter((b) => b !== a && partners.get(a, b) === 0).length]),
  );
  return (byes) => {
    const list = [...byes];
    let lost = 0;
    for (const id of list) lost += degree.get(id) ?? 0;
    for (let i = 0; i < list.length; i += 1) {
      for (let j = i + 1; j < list.length; j += 1) {
        if (partners.get(list[i]!, list[j]!) === 0) lost -= 1;
      }
    }
    const backToBack = list.filter((id) => previousByes.has(id)).length;
    return -lost - backToBack * BACK_TO_BACK_PENALTY;
  };
}

function opponentCost(opponents: PairCounter, x: Pair, y: Pair): number {
  return x.reduce((sum, a) => sum + y.reduce((s, b) => s + opponents.get(a, b), 0), 0);
}

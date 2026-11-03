import { createHash, randomInt } from "node:crypto";
import { and, asc, eq, gte, inArray, max } from "drizzle-orm";
import { TransactionRollbackError } from "drizzle-orm";
import { replanAmericano, type Leg, type PlannedRound } from "@/domain/scheduling";
import { AppError } from "@/lib/api-response";
import type { Database, Transaction } from "@/server/db/client";
import { matches, players, rounds, substitutions, tournaments } from "@/server/db/schema";
import { loadSchedule } from "./schedule-load";
import { saveRounds } from "./schedule-store";

type TournamentRow = typeof tournaments.$inferSelect;
type PlayerRow = typeof players.$inferSelect;

export type PreviewRound = {
  readonly number: number;
  readonly matches: readonly {
    readonly court: number;
    readonly teamA: readonly [string, string];
    readonly teamB: readonly [string, string];
  }[];
  readonly byes: readonly string[];
};

/** What the host sees before confirming: the upcoming rounds, by player name. */
export type SchedulePreview = {
  readonly seed: number;
  /** SHA-256 of the plan; Confirm must send it back unchanged. */
  readonly planHash: string;
  readonly fromRound: number;
  /** Upcoming rounds before the change, for "Rounds left: 6 → 8". */
  readonly roundsBefore: number;
  readonly rounds: readonly PreviewRound[];
};

export type PlanOptions = {
  readonly dryRun?: boolean;
  readonly seed?: number;
  readonly planHash?: string;
};

export type ScheduleState = {
  readonly tournament: TournamentRow;
  readonly roster: readonly PlayerRow[];
  readonly schedule: readonly PlannedRound[];
  /** Round number → whether every match in it is still `scheduled`. */
  readonly untouched: ReadonlyMap<number, boolean>;
  /** `${round}:${court}` → match status. */
  readonly statuses: ReadonlyMap<string, MatchStatus>;
};

type MatchStatus = (typeof matches.$inferSelect)["status"];

export const slotKey = (round: number, court: number) => `${round}:${court}`;

const SEED_RANGE = 2 ** 31;
const PLAN_CHANGED = "The schedule changed — check the new preview.";

/** Locks the tournament row and requires it to be running. */
export async function lockRunningTournament(
  tx: Transaction,
  tournamentId: string,
  message = "This tournament is not running.",
): Promise<TournamentRow> {
  const [tournament] = await tx
    .select()
    .from(tournaments)
    .where(eq(tournaments.id, tournamentId))
    .for("update")
    .limit(1);
  if (!tournament) throw new AppError("NOT_FOUND", "Tournament not found.");
  if (tournament.status !== "active") throw new AppError("INVALID_STATE", message);
  return tournament;
}

export async function loadScheduleState(
  tx: Transaction,
  tournament: TournamentRow,
): Promise<ScheduleState> {
  const [roster, schedule, statusRows] = await Promise.all([
    tx
      .select()
      .from(players)
      .where(eq(players.tournamentId, tournament.id))
      .orderBy(asc(players.position)),
    loadSchedule(tx, tournament.id),
    tx
      .select({ number: rounds.number, court: matches.court, status: matches.status })
      .from(matches)
      .innerJoin(rounds, eq(rounds.id, matches.roundId))
      .where(eq(matches.tournamentId, tournament.id)),
  ]);
  const untouched = new Map(schedule.map((r) => [r.number, true]));
  for (const row of statusRows) if (row.status !== "scheduled") untouched.set(row.number, false);
  const statuses = new Map(statusRows.map((row) => [slotKey(row.number, row.court), row.status]));
  return { tournament, roster, schedule, untouched, statuses };
}

export const activePlayers = (state: ScheduleState) =>
  state.roster.filter((p) => p.status === "active");

export const lastRoundNumber = (state: ScheduleState) => state.schedule.at(-1)?.number ?? 0;

/**
 * Lowest round a replan may touch: the current leg only, and never a round with (or before)
 * a temporary substitution, which a reschedule would undo.
 */
export async function minReplanRound(
  tx: Transaction,
  state: ScheduleState,
  requested: number,
): Promise<number> {
  const [temporary] = await tx
    .select({ last: max(substitutions.fromRound) })
    .from(substitutions)
    .where(
      and(eq(substitutions.tournamentId, state.tournament.id), eq(substitutions.type, "temporary")),
    );
  const legStart = state.schedule.find((r) => r.leg === state.tournament.currentLeg)?.number ?? 1;
  return Math.max(requested, legStart, (temporary?.last ?? 0) + 1);
}

/** Smallest r ≥ minRound such that every round from r on has not started. */
export function replanStartRound(state: ScheduleState, minRound: number): number {
  let start = Math.max(minRound, lastRoundNumber(state) + 1);
  for (let r = lastRoundNumber(state); r >= minRound; r -= 1) {
    if (!state.untouched.get(r)) break;
    start = r;
  }
  return start;
}

export type UpcomingPlan = {
  readonly startRound: number;
  readonly roundsBefore: number;
  readonly planned: readonly PlannedRound[];
  readonly seed: number;
};

/** Rebuilds every round from `startRound` on for the active players (Americano). */
export function planUpcoming(
  state: ScheduleState,
  startRound: number,
  mode: "keep" | "cover",
  seed: number,
): UpcomingPlan {
  const history = state.schedule.filter((r) => r.number < startRound);
  const roundsBefore = state.schedule.length - history.length;
  const leg = (state.schedule.find((r) => r.number >= startRound)?.leg ??
    state.tournament.currentLeg) as Leg;
  const result = replanAmericano({
    history,
    players: activePlayers(state).map((p) => ({ id: p.id, joinedRound: p.joinedRound })),
    courts: state.tournament.courts,
    seed,
    startRound,
    leg,
    rounds: mode === "keep" ? roundsBefore : "cover",
  });
  if (!result.ok) throw new AppError("VALIDATION_ERROR", result.error.message);
  return { startRound, roundsBefore, planned: result.value, seed };
}

export function resolveSeed(options: PlanOptions): number {
  return options.seed ?? randomInt(SEED_RANGE);
}

export function previewOf(state: ScheduleState, plan: UpcomingPlan): SchedulePreview {
  const names = new Map(state.roster.map((p) => [p.id, p.name]));
  const name = (id: string) => names.get(id) ?? "?";
  const previewRounds: PreviewRound[] = plan.planned.map((round) => ({
    number: round.number,
    matches: round.matches.map((m) => ({
      court: m.court,
      teamA: [name(m.teamA[0]), name(m.teamA[1])] as const,
      teamB: [name(m.teamB[0]), name(m.teamB[1])] as const,
    })),
    byes: round.byes.map(name),
  }));
  const planHash = createHash("sha256")
    .update(JSON.stringify({ from: plan.startRound, rounds: previewRounds }))
    .digest("hex");
  return {
    seed: plan.seed,
    planHash,
    fromRound: plan.startRound,
    roundsBefore: plan.roundsBefore,
    rounds: previewRounds,
  };
}

/** On Confirm, the recomputed plan must be the one the host previewed. */
export function assertPlanMatches(preview: SchedulePreview, options: PlanOptions): void {
  if (options.dryRun || options.planHash === undefined) return;
  if (options.planHash !== preview.planHash) throw new AppError("VERSION_CONFLICT", PLAN_CHANGED);
}

/**
 * Replaces every round from `startRound` on with the plan. Only matches that are still
 * `scheduled` are deleted (they have no score history); anything else means a conflict.
 */
export async function saveUpcoming(
  tx: Transaction,
  tournamentId: string,
  plan: UpcomingPlan,
): Promise<void> {
  const upcoming = await tx
    .select({ id: rounds.id })
    .from(rounds)
    .where(and(eq(rounds.tournamentId, tournamentId), gte(rounds.number, plan.startRound)));
  const roundIds = upcoming.map((r) => r.id);
  if (roundIds.length > 0) {
    const locked = await tx
      .select({ status: matches.status })
      .from(matches)
      .where(inArray(matches.roundId, roundIds))
      .for("update");
    if (locked.some((m) => m.status !== "scheduled")) {
      throw new AppError("VERSION_CONFLICT", PLAN_CHANGED);
    }
    await tx.delete(rounds).where(inArray(rounds.id, roundIds));
  }
  await saveRounds(tx, tournamentId, plan.planned, null);
  await activateFirstPending(tx, tournamentId);
}

/** Keeps exactly one round active: if none is, the lowest pending round becomes active. */
async function activateFirstPending(tx: Transaction, tournamentId: string): Promise<void> {
  const [active] = await tx
    .select({ id: rounds.id })
    .from(rounds)
    .where(and(eq(rounds.tournamentId, tournamentId), eq(rounds.status, "active")))
    .limit(1);
  if (active) return;
  const [next] = await tx
    .select({ id: rounds.id })
    .from(rounds)
    .where(and(eq(rounds.tournamentId, tournamentId), eq(rounds.status, "pending")))
    .orderBy(asc(rounds.number))
    .limit(1);
  if (next) await tx.update(rounds).set({ status: "active" }).where(eq(rounds.id, next.id));
}

/**
 * Runs `work` in a transaction. With `dryRun` everything it wrote is rolled back and only its
 * result is kept — previews share the exact code path of the real change.
 */
export async function inTransaction<T>(
  db: Database,
  dryRun: boolean,
  work: (tx: Transaction) => Promise<T>,
): Promise<T> {
  if (!dryRun) return db.transaction(work);
  let result: { value: T } | null = null;
  try {
    await db.transaction(async (tx) => {
      result = { value: await work(tx) };
      tx.rollback();
    });
  } catch (err) {
    if (!(err instanceof TransactionRollbackError)) throw err;
  }
  return (result as { value: T } | null)!.value;
}

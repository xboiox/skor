import { eq } from "drizzle-orm";
import { PLAYERS_PER_MATCH } from "@/domain/scheduling";
import { AppError } from "@/lib/api-response";
import { MAX_COURTS, type SettingsInput } from "@/lib/validation/tournament";
import type { Database, Transaction } from "@/server/db/client";
import { tournaments } from "@/server/db/schema";
import { notifyTournament } from "@/server/realtime/notify";
import {
  activePlayers,
  assertPlanMatches,
  inTransaction,
  loadScheduleState,
  lockRunningTournament,
  minReplanRound,
  planUpcoming,
  previewOf,
  replanStartRound,
  resolveSeed,
  saveUpcoming,
  type PlanOptions,
  type SchedulePreview,
  type ScheduleState,
} from "./schedule-plan";
import { scoringColumns } from "./scoring-columns";

export type SettingsResult = {
  /** Americano with a new number of courts: the rescheduled upcoming rounds. Otherwise null. */
  readonly schedule: SchedulePreview | null;
};

type ScoringColumns = ReturnType<typeof scoringColumns>;

const SCORING_KEYS = [
  "scoringType",
  "rallyPoints",
  "tennisMode",
  "tennisGames",
  "deuceRule",
] as const satisfies readonly (keyof ScoringColumns)[];

/**
 * Edit tournament while it runs: name, date, scoring format and courts. Americano with a new
 * number of courts reschedules the rounds that have not started (preview / seed / planHash as
 * for roster changes); Mexicano picks the courts up at Next round.
 */
export async function updateSettings(
  db: Database,
  tournamentId: string,
  input: SettingsInput,
  options: PlanOptions,
): Promise<SettingsResult> {
  return inTransaction(db, options.dryRun ?? false, async (tx) => {
    const tournament = await lockRunningTournament(
      tx,
      tournamentId,
      "The tournament can be edited while it is running.",
    );
    const state = await loadScheduleState(tx, tournament);
    const scoring = scoringColumns(input.scoring);
    assertScoringChange(state, scoring);
    assertCourts(state, input.courts);

    const isReplan = tournament.matchType === "americano" && input.courts !== tournament.courts;
    const startRound = isReplan
      ? replanStartRound(state, await minReplanRound(tx, state, 1))
      : null;
    await tx
      .update(tournaments)
      .set({ name: input.name, date: input.date, courts: input.courts, ...scoring })
      .where(eq(tournaments.id, tournamentId));

    const schedule = startRound === null ? null : await reschedule(tx, state, startRound, options);
    await notifyTournament(tx, {
      tournamentId,
      type: "tournament.updated",
      ...(schedule ? { reason: "schedule" as const } : {}),
    });
    return { schedule };
  });
}

function assertScoringChange(state: ScheduleState, next: ScoringColumns): void {
  const { tournament, statuses } = state;
  if (SCORING_KEYS.every((key) => tournament[key] === next[key])) return;

  const all = [...statuses.values()];
  if (all.some((s) => s === "in_progress" || s === "submitted")) {
    throw new AppError("INVALID_STATE", "Finish or approve the matches in play first.");
  }
  if (next.scoringType !== tournament.scoringType && all.some((s) => s !== "scheduled")) {
    throw new AppError(
      "INVALID_STATE",
      "Rally and tennis scoring can't be swapped once scores are in.",
    );
  }
}

function assertCourts(state: ScheduleState, courts: number): void {
  if (courts === state.tournament.courts) return;
  const active = activePlayers(state).length;
  const most = Math.min(MAX_COURTS, Math.floor(active / PLAYERS_PER_MATCH));
  if (courts > most) {
    throw new AppError(
      "VALIDATION_ERROR",
      `With ${active} players, use at most ${most} ${most === 1 ? "court" : "courts"}.`,
    );
  }
}

async function reschedule(
  tx: Transaction,
  state: ScheduleState,
  startRound: number,
  options: PlanOptions,
): Promise<SchedulePreview> {
  const changed = await loadScheduleState(tx, await currentRow(tx, state.tournament.id));
  const plan = planUpcoming(changed, startRound, "cover", resolveSeed(options));
  const preview = previewOf(changed, plan);
  assertPlanMatches(preview, options);
  await saveUpcoming(tx, state.tournament.id, plan);
  return preview;
}

async function currentRow(tx: Transaction, tournamentId: string) {
  const [row] = await tx.select().from(tournaments).where(eq(tournaments.id, tournamentId));
  return row!;
}

import { eq } from "drizzle-orm";
import { MIN_PLAYERS } from "@/domain/scheduling";
import { AppError } from "@/lib/api-response";
import { MAX_PLAYERS, type Gender } from "@/lib/validation/tournament";
import type { Database, Transaction } from "@/server/db/client";
import { players } from "@/server/db/schema";
import { notifyTournament } from "@/server/realtime/notify";
import { assertNameAvailable, nextPosition, parsePlayerName } from "./players";
import {
  activePlayers,
  assertPlanMatches,
  inTransaction,
  lastRoundNumber,
  loadScheduleState,
  lockRunningTournament,
  minReplanRound,
  planUpcoming,
  previewOf,
  replanStartRound,
  resolveSeed,
  saveUpcoming,
  slotKey,
  type PlanOptions,
  type SchedulePreview,
  type ScheduleState,
} from "./schedule-plan";

export type RosterChange =
  | { readonly action: "add"; readonly name: string; readonly gender?: Gender | null }
  | { readonly action: "remove"; readonly playerId: string }
  | { readonly action: "shuffle" };

export type RosterChangeResult = {
  /** First round the change applies to. */
  readonly fromRound: number;
  /** Americano: the upcoming rounds after the change. Mexicano: null (built by Next round). */
  readonly schedule: SchedulePreview | null;
};

/**
 * Adds a late player, removes a player (no substitute) or reshuffles the upcoming rounds while
 * the tournament runs. Americano reschedules every round that has not started; `dryRun` returns
 * the preview without saving, and Confirm must send back its `seed` and `planHash`.
 */
export async function changeRoster(
  db: Database,
  tournamentId: string,
  change: RosterChange,
  options: PlanOptions,
): Promise<RosterChangeResult> {
  return inTransaction(db, options.dryRun ?? false, async (tx) => {
    const tournament = await lockRunningTournament(
      tx,
      tournamentId,
      "Players can be changed while the tournament is running.",
    );
    const state = await loadScheduleState(tx, tournament);
    if (tournament.matchType === "mexicano") return changeMexicano(tx, state, change);

    const startRound = replanStartRound(state, await minReplanRound(tx, state, 1));
    if (change.action === "shuffle" && startRound > lastRoundNumber(state)) {
      throw new AppError("INVALID_STATE", "There are no upcoming rounds to shuffle.");
    }
    await applyChange(tx, state, change, startRound);

    const changed = await loadScheduleState(tx, tournament);
    const plan = planUpcoming(
      changed,
      startRound,
      change.action === "shuffle" ? "keep" : "cover",
      resolveSeed(options),
    );
    const preview = previewOf(changed, plan);
    assertPlanMatches(preview, options);
    await saveUpcoming(tx, tournamentId, plan);
    await notifyTournament(tx, { tournamentId, type: "tournament.updated", reason: "schedule" });
    return { fromRound: startRound, schedule: preview };
  });
}

async function changeMexicano(
  tx: Transaction,
  state: ScheduleState,
  change: RosterChange,
): Promise<RosterChangeResult> {
  if (change.action === "shuffle") {
    throw new AppError(
      "INVALID_STATE",
      "Mexicano rounds follow the standings, so there is nothing to shuffle.",
    );
  }
  const nextRound = lastRoundNumber(state) + 1;
  await applyChange(tx, state, change, nextRound);
  await notifyTournament(tx, { tournamentId: state.tournament.id, type: "tournament.updated" });
  return { fromRound: nextRound, schedule: null };
}

async function applyChange(
  tx: Transaction,
  state: ScheduleState,
  change: RosterChange,
  fromRound: number,
): Promise<void> {
  if (change.action === "add")
    await addLatePlayer(tx, state, change.name, change.gender ?? null, fromRound);
  if (change.action === "remove") await removePlayer(tx, state, change.playerId, fromRound);
}

async function addLatePlayer(
  tx: Transaction,
  state: ScheduleState,
  rawName: string,
  gender: Gender | null,
  fromRound: number,
): Promise<void> {
  const name = parsePlayerName(rawName);
  const tournamentId = state.tournament.id;
  if (state.roster.length >= MAX_PLAYERS) {
    throw new AppError("VALIDATION_ERROR", `A tournament can have at most ${MAX_PLAYERS} players.`);
  }
  await assertNameAvailable(tx, tournamentId, name);
  await tx.insert(players).values({
    tournamentId,
    name,
    position: await nextPosition(tx, tournamentId),
    joinedRound: fromRound,
    joinedAs: "late",
    gender,
  });
}

/** Withdraws a player from `fromRound` on; refused while they still have a match to play before it. */
async function removePlayer(
  tx: Transaction,
  state: ScheduleState,
  playerId: string,
  fromRound: number,
): Promise<void> {
  const player = state.roster.find((p) => p.id === playerId);
  if (!player) throw new AppError("NOT_FOUND", "Player not found.");
  if (player.status === "withdrawn") {
    throw new AppError("VALIDATION_ERROR", `${player.name} has already left.`);
  }
  if (activePlayers(state).length - 1 < MIN_PLAYERS) {
    throw new AppError("VALIDATION_ERROR", `At least ${MIN_PLAYERS} players must remain.`);
  }
  const pending = pendingRoundOf(state, playerId, fromRound);
  if (pending !== null) {
    throw new AppError(
      "INVALID_STATE",
      `${player.name} still has a match in round ${pending}. Replace them for that match or enter its score first.`,
    );
  }
  await tx
    .update(players)
    .set({ status: "withdrawn", withdrawnFromRound: fromRound })
    .where(eq(players.id, playerId));
}

/** A round before `fromRound` where the player's match has not started yet, if any. */
function pendingRoundOf(state: ScheduleState, playerId: string, fromRound: number): number | null {
  const round = state.schedule.find(
    (r) =>
      r.number < fromRound &&
      r.matches.some(
        (m) =>
          [...m.teamA, ...m.teamB].includes(playerId) &&
          state.statuses.get(slotKey(r.number, m.court)) === "scheduled",
      ),
  );
  return round?.number ?? null;
}

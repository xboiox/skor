import { and, eq, inArray } from "drizzle-orm";
import { planSubstitution, type ScheduledMatch, type SubstitutionPlan } from "@/domain/scheduling";
import { AppError } from "@/lib/api-response";
import { notifyTournament } from "@/server/realtime/notify";
import type { Database, Transaction } from "@/server/db/client";
import {
  matches,
  players,
  roundByes,
  rounds,
  substitutions,
  tournaments,
} from "@/server/db/schema";
import { assertNameAvailable, nextPosition, parsePlayerName } from "./players";
import {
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
} from "./schedule-plan";

export type SubstitutionRequest = {
  readonly type: "temporary" | "permanent";
  readonly fromRound: number;
  readonly outPlayerId: string;
  readonly substitute:
    | { readonly source: "new_player"; readonly name: string }
    | { readonly source: "bye_player"; readonly playerId: string };
};

export type SubstitutionResult = {
  readonly inPlayer: { readonly id: string | null; readonly name: string };
  /** Matches whose slot changes and that stay in the schedule, as round/court for display. */
  readonly affected: readonly { readonly round: number; readonly court: number }[];
  /** Americano: the upcoming rounds, rescheduled with the same number of rounds. */
  readonly schedule: SchedulePreview | null;
};

async function loadState(tx: Transaction, tournamentId: string) {
  const [roster, roundRows, matchRows] = await Promise.all([
    tx.select().from(players).where(eq(players.tournamentId, tournamentId)),
    tx.select().from(rounds).where(eq(rounds.tournamentId, tournamentId)),
    tx.select().from(matches).where(eq(matches.tournamentId, tournamentId)),
  ]);
  const roundNumber = new Map(roundRows.map((r) => [r.id, r.number]));
  const roundId = new Map(roundRows.map((r) => [r.number, r.id]));
  const byeRows = roundRows.length
    ? await tx
        .select()
        .from(roundByes)
        .where(
          inArray(
            roundByes.roundId,
            roundRows.map((r) => r.id),
          ),
        )
    : [];
  const schedule: ScheduledMatch[] = matchRows.map((m) => ({
    id: m.id,
    roundNumber: roundNumber.get(m.roundId)!,
    status: m.status,
    teamA: [m.teamA1, m.teamA2],
    teamB: [m.teamB1, m.teamB2],
  }));
  const byes = roundRows.map((r) => ({
    roundNumber: r.number,
    playerIds: byeRows.filter((b) => b.roundId === r.id).map((b) => b.playerId),
  }));
  return {
    roster,
    schedule,
    byes,
    roundId,
    courtOf: new Map(matchRows.map((m) => [m.id, m.court])),
  };
}

async function applyPlan(
  tx: Transaction,
  plan: SubstitutionPlan,
  roundId: ReadonlyMap<number, string>,
): Promise<void> {
  for (const update of plan.matchUpdates) {
    await tx
      .update(matches)
      .set({
        teamA1: update.teamA[0],
        teamA2: update.teamA[1],
        teamB1: update.teamB[0],
        teamB2: update.teamB[1],
      })
      .where(and(eq(matches.id, update.matchId), eq(matches.status, "scheduled")));
  }
  for (const bye of plan.byeUpdates) {
    const id = roundId.get(bye.roundNumber)!;
    await tx.delete(roundByes).where(eq(roundByes.roundId, id));
    if (bye.playerIds.length > 0) {
      await tx
        .insert(roundByes)
        .values(bye.playerIds.map((playerId) => ({ roundId: id, playerId })));
    }
  }
  for (const { playerId, ...changes } of plan.playerUpdates) {
    await tx.update(players).set(changes).where(eq(players.id, playerId));
  }
}

/**
 * Replaces a player (temporary or permanent). Americano then reschedules the rounds after it
 * that have not started, keeping their number (A10). With `dryRun` nothing is saved — the wizard
 * uses it to preview the change; Confirm sends back the preview's `seed` and `planHash`.
 */
export async function substitutePlayer(
  db: Database,
  tournamentId: string,
  request: SubstitutionRequest,
  options: PlanOptions & { readonly actorUserId?: string | null } = {},
): Promise<SubstitutionResult> {
  const isDryRun = options.dryRun ?? false;
  return inTransaction(db, isDryRun, async (tx) => {
    const tournament = await lockRunningTournament(
      tx,
      tournamentId,
      "Players can be replaced while the tournament is running.",
    );
    const state = await loadState(tx, tournamentId);
    const inPlayer = await resolveSubstitute(tx, tournamentId, request, state.roster);

    const plan = planSubstitution({
      type: request.type,
      fromRound: request.fromRound,
      outPlayerId: request.outPlayerId,
      substitute: { source: request.substitute.source, playerId: inPlayer.id },
      players: [
        ...state.roster.map((p) => ({ id: p.id, status: p.status })),
        // A new player was created after the roster was loaded.
        ...(request.substitute.source === "new_player"
          ? [{ id: inPlayer.id, status: "active" as const }]
          : []),
      ],
      matches: state.schedule,
      byes: state.byes,
    });
    if (!plan.ok) throw new AppError("VALIDATION_ERROR", plan.error.message);

    await applyPlan(tx, plan.value, state.roundId);
    await tx.insert(substitutions).values({
      tournamentId,
      type: request.type,
      fromRound: request.fromRound,
      outPlayerId: request.outPlayerId,
      inPlayerId: inPlayer.id,
      source: request.substitute.source,
      affectedMatchIds: plan.value.matchUpdates.map((u) => u.matchId),
      createdByUserId: options.actorUserId ?? null,
    });

    const schedule =
      tournament.matchType === "americano"
        ? await rescheduleAfter(tx, tournament, request, options)
        : null;
    const keptBefore = schedule?.fromRound ?? Number.POSITIVE_INFINITY;
    const kept = plan.value.matchUpdates
      .map((u) => ({
        round: state.schedule.find((m) => m.id === u.matchId)!.roundNumber,
        court: state.courtOf.get(u.matchId)!,
      }))
      .filter((a) => a.round < keptBefore);
    // A permanent substitute also plays wherever the new schedule puts them.
    const rescheduled =
      schedule && request.type === "permanent" ? slotsOfPlayer(schedule, inPlayer.name) : [];
    const affected = [...kept, ...rescheduled].sort(
      (a, b) => a.round - b.round || a.court - b.court,
    );

    await notifyTournament(tx, {
      tournamentId,
      type: "tournament.updated",
      ...(schedule ? { reason: "schedule" as const } : {}),
    });
    return {
      inPlayer: {
        id: isDryRun && request.substitute.source === "new_player" ? null : inPlayer.id,
        name: inPlayer.name,
      },
      affected,
      schedule,
    };
  });
}

/** The new player is created (rolled back on a preview); a bye player is looked up. */
async function resolveSubstitute(
  tx: Transaction,
  tournamentId: string,
  request: SubstitutionRequest,
  roster: readonly (typeof players.$inferSelect)[],
): Promise<{ id: string; name: string }> {
  const { substitute } = request;
  if (substitute.source === "bye_player") {
    const found = roster.find((p) => p.id === substitute.playerId);
    return { id: substitute.playerId, name: found?.name ?? "" };
  }
  const name = parsePlayerName(substitute.name);
  await assertNameAvailable(tx, tournamentId, name);
  const [created] = await tx
    .insert(players)
    .values({
      tournamentId,
      name,
      position: await nextPosition(tx, tournamentId),
      joinedRound: request.fromRound,
      joinedAs: "substitute",
    })
    .returning({ id: players.id, name: players.name });
  return created!;
}

function slotsOfPlayer(
  schedule: SchedulePreview,
  name: string,
): { round: number; court: number }[] {
  return schedule.rounds.flatMap((round) =>
    round.matches
      .filter((m) => [...m.teamA, ...m.teamB].includes(name))
      .map((m) => ({ round: round.number, court: m.court })),
  );
}

/** Americano: rounds after the replaced one are rebuilt with the same count, for fair byes. */
async function rescheduleAfter(
  tx: Transaction,
  tournament: typeof tournaments.$inferSelect,
  request: SubstitutionRequest,
  options: PlanOptions,
): Promise<SchedulePreview> {
  const state = await loadScheduleState(tx, tournament);
  const requested = request.type === "temporary" ? request.fromRound + 1 : request.fromRound;
  const startRound = replanStartRound(state, await minReplanRound(tx, state, requested));
  const plan = planUpcoming(state, startRound, "keep", resolveSeed(options));
  const preview = previewOf(state, plan);
  assertPlanMatches(preview, options);
  await saveUpcoming(tx, tournament.id, plan);
  return preview;
}

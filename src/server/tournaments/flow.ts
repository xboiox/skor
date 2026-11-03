import { and, asc, desc, eq, ne } from "drizzle-orm";
import { computeLeaderboard } from "@/domain/leaderboard";
import {
  countSitOuts,
  generateMexicanoRound,
  replanAmericano,
  repeatAsSecondLeg,
  type PlannedRound,
} from "@/domain/scheduling";
import { AppError } from "@/lib/api-response";
import { notifyTournament } from "@/server/realtime/notify";
import type { Database, Transaction } from "@/server/db/client";
import { matches, players, rounds, substitutions, tournaments } from "@/server/db/schema";
import { loadSchedule } from "./schedule-load";
import { saveRounds } from "./schedule-store";

async function lockActiveTournament(tx: Transaction, tournamentId: string) {
  const [tournament] = await tx
    .select()
    .from(tournaments)
    .where(eq(tournaments.id, tournamentId))
    .for("update")
    .limit(1);
  if (!tournament) throw new AppError("NOT_FOUND", "Tournament not found.");
  if (tournament.status !== "active")
    throw new AppError("INVALID_STATE", "This tournament is not running.");
  return tournament;
}

/** Mexicano: builds the next round from the approved standings once the current round is fully approved. */
export async function nextMexicanoRound(
  db: Database,
  tournamentId: string,
): Promise<{ number: number }> {
  return db.transaction(async (tx) => {
    const tournament = await lockActiveTournament(tx, tournamentId);
    if (tournament.matchType !== "mexicano") {
      throw new AppError(
        "INVALID_STATE",
        "Americano rounds are all scheduled when the tournament starts.",
      );
    }

    const [latest] = await tx
      .select()
      .from(rounds)
      .where(eq(rounds.tournamentId, tournamentId))
      .orderBy(desc(rounds.number))
      .limit(1);
    const [open] = await tx
      .select({ id: matches.id })
      .from(matches)
      .where(and(eq(matches.roundId, latest!.id), ne(matches.status, "approved")))
      .limit(1);
    if (open)
      throw new AppError("INVALID_STATE", `Approve every result of round ${latest!.number} first.`);

    const [roster, matchRows, schedule] = await Promise.all([
      tx.select().from(players).where(eq(players.tournamentId, tournamentId)),
      tx.select().from(matches).where(eq(matches.tournamentId, tournamentId)),
      loadSchedule(tx, tournamentId),
    ]);
    const board = computeLeaderboard({
      mode: "final",
      players: roster.map((p) => ({
        id: p.id,
        name: p.name,
        status: p.status,
        joinedAs: p.joinedAs,
      })),
      matches: matchRows.map((m) => ({
        id: m.id,
        status: m.status,
        teamA: [m.teamA1, m.teamA2] as const,
        teamB: [m.teamB1, m.teamB2] as const,
        scoreA: m.scoreA,
        scoreB: m.scoreB,
      })),
    });
    const active = roster.filter((p) => p.status === "active");
    const activeIds = new Set(active.map((p) => p.id));
    const number = latest!.number + 1;
    const lastPlaying = new Set(schedule.at(-1)!.matches.flatMap((m) => [...m.teamA, ...m.teamB]));

    const round = generateMexicanoRound({
      ranking: board.rows.filter((r) => activeIds.has(r.playerId)).map((r) => r.playerId),
      courts: tournament.courts,
      roundNumber: number,
      sitOutCounts: countSitOuts(
        schedule,
        active.map((p) => ({ id: p.id, joinedRound: p.joinedRound })),
      ),
      previousByes: new Set(active.map((p) => p.id).filter((id) => !lastPlaying.has(id))),
      seed: tournament.rngSeed + number,
    });
    if (!round.ok) throw new AppError("VALIDATION_ERROR", round.error.message);

    await saveRounds(tx, tournamentId, [round.value], number);
    await notifyTournament(tx, { tournamentId, type: "tournament.updated" });
    return { number };
  });
}

/** out → in for permanent substitutions, following chains (A replaced by B, later B by C → A maps to C). */
function permanentReplacements(rows: readonly SubstitutionRow[]): Map<string, string> {
  const direct = new Map(rows.filter((r) => r.type === "permanent").map((r) => [r.out, r.in]));
  const resolve = (id: string, seen = new Set<string>()): string => {
    const next = direct.get(id);
    if (!next || seen.has(next)) return id;
    return resolve(next, new Set([...seen, id]));
  };
  return new Map([...direct.keys()].map((id) => [id, resolve(id)]));
}

type SubstitutionRow = {
  readonly type: "temporary" | "permanent";
  readonly fromRound: number;
  readonly out: string;
  readonly in: string;
  readonly source: "new_player" | "bye_player";
};

/** Puts the original player back where a one-round substitute stood in (and the bye player back on the bye). */
function withoutTemporary(
  schedule: readonly PlannedRound[],
  rows: readonly SubstitutionRow[],
): PlannedRound[] {
  return schedule.map((round) => {
    const subs = rows.filter((r) => r.type === "temporary" && r.fromRound === round.number);
    if (subs.length === 0) return round;
    const back = new Map(subs.map((r) => [r.in, r.out]));
    const swap = (id: string) => back.get(id) ?? id;
    return {
      ...round,
      matches: round.matches.map((m) => ({
        ...m,
        teamA: [swap(m.teamA[0]), swap(m.teamA[1])] as const,
        teamB: [swap(m.teamB[0]), swap(m.teamB[1])] as const,
      })),
      byes: [...round.byes, ...subs.filter((r) => r.source === "bye_player").map((r) => r.in)],
    };
  });
}

function withReplacements(
  schedule: readonly PlannedRound[],
  replace: ReadonlyMap<string, string>,
): PlannedRound[] {
  const swap = (id: string) => replace.get(id) ?? id;
  return schedule.map((round) => ({
    ...round,
    matches: round.matches.map((m) => ({
      ...m,
      teamA: [swap(m.teamA[0]), swap(m.teamA[1])] as const,
      teamB: [swap(m.teamB[0]), swap(m.teamB[1])] as const,
    })),
    byes: round.byes.map(swap),
  }));
}

const playersIn = (schedule: readonly PlannedRound[]) =>
  new Set(
    schedule.flatMap((r) => [...r.byes, ...r.matches.flatMap((m) => [...m.teamA, ...m.teamB])]),
  );

/**
 * Americano home/away: replays the first leg with sides swapped (once). When players were added
 * or removed, the mirror no longer fits the roster, so a fresh second leg is built instead.
 */
export async function repeatAmericano(
  db: Database,
  tournamentId: string,
): Promise<{ rounds: number }> {
  return db.transaction(async (tx) => {
    const tournament = await lockActiveTournament(tx, tournamentId);
    if (tournament.matchType !== "americano") {
      throw new AppError("INVALID_STATE", "Repeat is for Americano. In Mexicano, use Next round.");
    }
    if (tournament.currentLeg === 2)
      throw new AppError("INVALID_STATE", "This tournament has already been repeated.");

    const [schedule, subs, roster] = await Promise.all([
      loadSchedule(tx, tournamentId),
      tx
        .select({
          type: substitutions.type,
          fromRound: substitutions.fromRound,
          out: substitutions.outPlayerId,
          in: substitutions.inPlayerId,
          source: substitutions.source,
        })
        .from(substitutions)
        .where(eq(substitutions.tournamentId, tournamentId)),
      tx
        .select()
        .from(players)
        .where(and(eq(players.tournamentId, tournamentId), eq(players.status, "active")))
        .orderBy(asc(players.position)),
    ]);
    const firstLeg = withReplacements(
      withoutTemporary(
        schedule.filter((r) => r.leg === 1),
        subs,
      ),
      permanentReplacements(subs),
    );
    const secondLeg = secondLegFor(firstLeg, schedule, roster, tournament);

    const [running] = await tx
      .select({ id: rounds.id })
      .from(rounds)
      .where(and(eq(rounds.tournamentId, tournamentId), ne(rounds.status, "completed")))
      .limit(1);
    await saveRounds(tx, tournamentId, secondLeg, running ? null : (secondLeg[0]?.number ?? null));
    await tx.update(tournaments).set({ currentLeg: 2 }).where(eq(tournaments.id, tournamentId));
    await notifyTournament(tx, { tournamentId, type: "tournament.updated" });
    return { rounds: secondLeg.length };
  });
}

function secondLegFor(
  firstLeg: readonly PlannedRound[],
  schedule: readonly PlannedRound[],
  roster: readonly (typeof players.$inferSelect)[],
  tournament: typeof tournaments.$inferSelect,
): PlannedRound[] {
  const mirrored = playersIn(firstLeg);
  const fitsRoster = mirrored.size === roster.length && roster.every((p) => mirrored.has(p.id));
  if (fitsRoster) {
    const mirror = repeatAsSecondLeg(firstLeg);
    if (!mirror.ok) throw new AppError("INVALID_STATE", mirror.error.message);
    return mirror.value;
  }
  const lastNumber = schedule.at(-1)?.number ?? 0;
  const fresh = replanAmericano({
    history: schedule,
    players: roster.map((p) => ({ id: p.id, joinedRound: p.joinedRound })),
    courts: tournament.courts,
    seed: tournament.rngSeed + lastNumber,
    startRound: lastNumber + 1,
    leg: 2,
    rounds: "cover",
  });
  if (!fresh.ok) throw new AppError("VALIDATION_ERROR", fresh.error.message);
  return fresh.value;
}

export async function endTournament(db: Database, tournamentId: string): Promise<void> {
  await db.transaction(async (tx) => {
    await lockActiveTournament(tx, tournamentId);
    await tx
      .update(tournaments)
      .set({ status: "finished" })
      .where(eq(tournaments.id, tournamentId));
    await notifyTournament(tx, { tournamentId, type: "tournament.updated" });
  });
}

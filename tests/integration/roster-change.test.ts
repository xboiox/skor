import { and, asc, eq, inArray } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { countSitOuts } from "@/domain/scheduling";
import { AppError } from "@/lib/api-response";
import { matches, players, rounds } from "@/server/db/schema";
import { createTournament } from "@/server/tournaments/create";
import { nextMexicanoRound, repeatAmericano } from "@/server/tournaments/flow";
import { changeRoster, type RosterChange } from "@/server/tournaments/roster-change";
import { loadSchedule } from "@/server/tournaments/schedule-load";
import { startTournament } from "@/server/tournaments/start";
import { substitutePlayer } from "@/server/tournaments/substitute";
import { connectTestDb, truncateAll } from "./test-db";

const { sql, db } = connectTestDb();

async function setup(
  options: { matchType?: "americano" | "mexicano"; players?: number; courts?: number } = {},
) {
  const { tournament } = await createTournament(
    db,
    {
      name: "Roster",
      date: "2026-11-07",
      matchType: options.matchType ?? "americano",
      courts: options.courts ?? 2,
      scoring: { type: "rally", totalPoints: 16 },
      players: Array.from({ length: options.players ?? 8 }, (_, i) => `P${i + 1}`),
    },
    { ownerId: null, guestTtlDays: 7 },
  );
  await startTournament(db, tournament.id);
  return tournament.id;
}

async function roundRows(tournamentId: string) {
  return db
    .select()
    .from(rounds)
    .where(eq(rounds.tournamentId, tournamentId))
    .orderBy(asc(rounds.number));
}

async function matchesOfRound(tournamentId: string, number: number) {
  const [round] = await db
    .select()
    .from(rounds)
    .where(and(eq(rounds.tournamentId, tournamentId), eq(rounds.number, number)));
  return db
    .select()
    .from(matches)
    .where(eq(matches.roundId, round!.id))
    .orderBy(asc(matches.court));
}

async function playerId(tournamentId: string, name: string): Promise<string> {
  const [row] = await db
    .select({ id: players.id })
    .from(players)
    .where(and(eq(players.tournamentId, tournamentId), eq(players.name, name)));
  return row!.id;
}

const slotsOf = (m: typeof matches.$inferSelect) => [m.teamA1, m.teamA2, m.teamB1, m.teamB2];

async function startMatch(matchId: string) {
  await db.update(matches).set({ status: "in_progress", scoreA: 1 }).where(eq(matches.id, matchId));
}

async function approveRound(tournamentId: string, number: number) {
  const ids = (await matchesOfRound(tournamentId, number)).map((m) => m.id);
  await db
    .update(matches)
    .set({ status: "approved", scoreA: 10, scoreB: 6 })
    .where(inArray(matches.id, ids));
}

async function previewThenConfirm(tournamentId: string, change: RosterChange) {
  const preview = await changeRoster(db, tournamentId, change, { dryRun: true });
  const saved = await changeRoster(db, tournamentId, change, {
    seed: preview.schedule?.seed,
    planHash: preview.schedule?.planHash,
  });
  return { preview, saved };
}

async function errorOf(promise: Promise<unknown>): Promise<AppError | null> {
  return promise.then(
    () => null,
    (err: unknown) => {
      if (err instanceof AppError) return err;
      throw err;
    },
  );
}

beforeEach(async () => {
  await truncateAll(sql);
});

afterAll(async () => {
  await sql.end();
});

describe("shuffle (Americano)", () => {
  it("previews without writing, then saves exactly the previewed plan", async () => {
    const id = await setup();
    const before = await db.select().from(matches).where(eq(matches.tournamentId, id));

    const preview = await changeRoster(db, id, { action: "shuffle" }, { dryRun: true });
    expect(preview.schedule).toMatchObject({ fromRound: 1, roundsBefore: 7 });
    expect(preview.schedule!.rounds).toHaveLength(7);
    const unchanged = await db.select().from(matches).where(eq(matches.tournamentId, id));
    expect(unchanged.map((m) => m.id).sort()).toEqual(before.map((m) => m.id).sort());

    const saved = await changeRoster(
      db,
      id,
      { action: "shuffle" },
      { seed: preview.schedule!.seed, planHash: preview.schedule!.planHash },
    );
    expect(saved.schedule!.planHash).toBe(preview.schedule!.planHash);
    const after = await roundRows(id);
    expect(after.map((r) => r.number)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(after.map((r) => r.status)).toEqual([
      "active",
      "pending",
      "pending",
      "pending",
      "pending",
      "pending",
      "pending",
    ]);
  });

  it("rejects a confirm whose plan no longer matches and changes nothing", async () => {
    const id = await setup();
    const preview = await changeRoster(db, id, { action: "shuffle" }, { dryRun: true });
    const [first] = await matchesOfRound(id, 1);
    await startMatch(first!.id); // someone started scoring meanwhile
    const before = await db.select().from(matches).where(eq(matches.tournamentId, id));

    const error = await errorOf(
      changeRoster(
        db,
        id,
        { action: "shuffle" },
        { seed: preview.schedule!.seed, planHash: preview.schedule!.planHash },
      ),
    );
    expect(error?.code).toBe("VERSION_CONFLICT");
    const after = await db.select().from(matches).where(eq(matches.tournamentId, id));
    expect(after.map((m) => m.id).sort()).toEqual(before.map((m) => m.id).sort());
  });

  it("keeps a round that has started and reshuffles only the rounds after it", async () => {
    const id = await setup();
    const roundOne = await matchesOfRound(id, 1);
    await startMatch(roundOne[0]!.id);

    const { saved } = await previewThenConfirm(id, { action: "shuffle" });
    expect(saved.schedule).toMatchObject({ fromRound: 2, roundsBefore: 6 });
    expect((await matchesOfRound(id, 1)).map((m) => m.id)).toEqual(roundOne.map((m) => m.id));
    expect(await roundRows(id)).toHaveLength(7);
  });

  it("is not available for Mexicano", async () => {
    const id = await setup({ matchType: "mexicano" });
    const error = await errorOf(changeRoster(db, id, { action: "shuffle" }, { dryRun: true }));
    expect(error?.code).toBe("INVALID_STATE");
  });
});

describe("add player", () => {
  it("Americano: a late player joins the upcoming rounds, which grow to include them", async () => {
    const id = await setup();
    const roundOne = await matchesOfRound(id, 1);
    await startMatch(roundOne[0]!.id);

    const { preview, saved } = await previewThenConfirm(id, { action: "add", name: "Late" });
    expect(await db.select().from(players).where(eq(players.name, "Late"))).toHaveLength(1);
    expect(preview.fromRound).toBe(2);
    expect(saved.schedule!.rounds.length).toBeGreaterThan(6);

    const late = await playerId(id, "Late");
    const [row] = await db.select().from(players).where(eq(players.id, late));
    expect(row).toMatchObject({ joinedAs: "late", joinedRound: 2, status: "active" });
    const roundTwo = await matchesOfRound(id, 2);
    const schedule = await loadSchedule(db, id);
    expect(
      schedule
        .filter((r) => r.number >= 2)
        .flatMap((r) => [...r.byes, ...r.matches.flatMap((m) => [...m.teamA, ...m.teamB])]),
    ).toContain(late);
    expect(roundTwo.length).toBeGreaterThan(0);
    expect((await matchesOfRound(id, 1)).map((m) => m.id)).toEqual(roundOne.map((m) => m.id));
  });

  it("preview does not create the player", async () => {
    const id = await setup();
    await changeRoster(db, id, { action: "add", name: "Ghost" }, { dryRun: true });
    expect(await db.select().from(players).where(eq(players.name, "Ghost"))).toHaveLength(0);
  });

  it("rejects a name that is already taken", async () => {
    const id = await setup();
    const error = await errorOf(
      changeRoster(db, id, { action: "add", name: "p1" }, { dryRun: true }),
    );
    expect(error?.code).toBe("VALIDATION_ERROR");
  });

  it("Mexicano: the player joins from the next round", async () => {
    const id = await setup({ matchType: "mexicano" });
    const result = await changeRoster(db, id, { action: "add", name: "Late" }, {});
    expect(result).toMatchObject({ fromRound: 2, schedule: null });

    await approveRound(id, 1);
    await nextMexicanoRound(db, id);
    const late = await playerId(id, "Late");
    const roundTwo = await loadSchedule(db, id).then((s) => s.find((r) => r.number === 2)!);
    expect([
      ...roundTwo.byes,
      ...roundTwo.matches.flatMap((m) => [...m.teamA, ...m.teamB]),
    ]).toContain(late);
  });
});

describe("remove player", () => {
  it("Americano: the player leaves every upcoming round and keeps their past results", async () => {
    const id = await setup({ players: 10 });
    await approveRound(id, 1);
    const out = (await matchesOfRound(id, 1))[0]!.teamA1;

    const { saved } = await previewThenConfirm(id, { action: "remove", playerId: out });
    expect(saved.fromRound).toBe(2);
    const [row] = await db.select().from(players).where(eq(players.id, out));
    expect(row).toMatchObject({ status: "withdrawn", withdrawnFromRound: 2 });

    const schedule = await loadSchedule(db, id);
    const upcoming = schedule.filter((r) => r.number >= 2);
    expect(
      upcoming.flatMap((r) => [...r.byes, ...r.matches.flatMap((m) => [...m.teamA, ...m.teamB])]),
    ).not.toContain(out);
    expect(slotsOf((await matchesOfRound(id, 1))[0]!)).toContain(out);
  });

  it("is refused while the player still has a match to play in a round that has started", async () => {
    const id = await setup();
    const [court1, court2] = await matchesOfRound(id, 1);
    await startMatch(court1!.id);
    const error = await errorOf(
      changeRoster(db, id, { action: "remove", playerId: court2!.teamA1 }, { dryRun: true }),
    );
    expect(error?.code).toBe("INVALID_STATE");
    expect(error?.message).toMatch(/round 1/);
  });

  it("is refused when fewer than 4 players would remain", async () => {
    const id = await setup({ players: 4, courts: 1 });
    await approveRound(id, 1);
    const out = (await matchesOfRound(id, 1))[0]!.teamA1;
    const error = await errorOf(changeRoster(db, id, { action: "remove", playerId: out }, {}));
    expect(error?.code).toBe("VALIDATION_ERROR");
  });

  it("Mexicano: refused while their match is not played yet, then they skip the next round", async () => {
    const id = await setup({ matchType: "mexicano", players: 9 });
    const out = (await matchesOfRound(id, 1))[0]!.teamA1;
    expect(
      (await errorOf(changeRoster(db, id, { action: "remove", playerId: out }, {})))?.code,
    ).toBe("INVALID_STATE");

    await approveRound(id, 1);
    expect(await changeRoster(db, id, { action: "remove", playerId: out }, {})).toMatchObject({
      fromRound: 2,
      schedule: null,
    });
    await nextMexicanoRound(db, id);
    const roundTwo = (await loadSchedule(db, id)).find((r) => r.number === 2)!;
    expect([
      ...roundTwo.byes,
      ...roundTwo.matches.flatMap((m) => [...m.teamA, ...m.teamB]),
    ]).not.toContain(out);
  });
});

describe("replace player (Americano) reschedules what follows", () => {
  it("temporary bye stand-in: same number of rounds, and sit-outs stay even", async () => {
    const id = await setup({ players: 10 });
    const before = await roundRows(id);
    const schedule = await loadSchedule(db, id);
    const roundOne = schedule[0]!;
    const out = roundOne.matches[0]!.teamA[0];
    const stand = roundOne.byes[0]!;

    const request = {
      type: "temporary" as const,
      fromRound: 1,
      outPlayerId: out,
      substitute: { source: "bye_player" as const, playerId: stand },
    };
    const preview = await substitutePlayer(db, id, request, { dryRun: true });
    expect(preview.schedule).toMatchObject({ fromRound: 2, roundsBefore: before.length - 1 });
    await substitutePlayer(db, id, request, {
      seed: preview.schedule!.seed,
      planHash: preview.schedule!.planHash,
    });

    const after = await loadSchedule(db, id);
    expect(after).toHaveLength(before.length);
    const roster = await db.select().from(players).where(eq(players.tournamentId, id));
    const sitOuts = countSitOuts(
      after,
      roster.map((p) => ({ id: p.id, joinedRound: p.joinedRound })),
    );
    const values = [...sitOuts.values()];
    expect(Math.max(...values) - Math.min(...values)).toBeLessThanOrEqual(1);
  });
});

describe("repeat after a roster change", () => {
  it("mirrors the first leg with the original player back in a temporary substitute's slot", async () => {
    const id = await setup();
    const [first] = await matchesOfRound(id, 1);
    const out = first!.teamA1;
    await substitutePlayer(db, id, {
      type: "temporary",
      fromRound: 1,
      outPlayerId: out,
      substitute: { source: "new_player", name: "OneOff" },
    });
    const oneOff = await playerId(id, "OneOff");
    const firstLegRounds = (await roundRows(id)).length;

    await repeatAmericano(db, id);
    const [mirror] = await matchesOfRound(id, firstLegRounds + 1);
    expect(slotsOf(mirror!)).toContain(out);
    expect(slotsOf(mirror!)).not.toContain(oneOff);
  });

  it("builds a fresh second leg for the current players", async () => {
    const id = await setup();
    await previewThenConfirm(id, { action: "add", name: "Late" });
    const late = await playerId(id, "Late");
    const firstLegRounds = (await roundRows(id)).length;

    await repeatAmericano(db, id);
    const secondLeg = (await loadSchedule(db, id)).filter((r) => r.leg === 2);
    expect(secondLeg.length).toBeGreaterThan(0);
    expect(secondLeg[0]!.number).toBe(firstLegRounds + 1);
    const everyone = secondLeg.flatMap((r) => [
      ...r.byes,
      ...r.matches.flatMap((m) => [...m.teamA, ...m.teamB]),
    ]);
    expect(everyone).toContain(late);
  });
});

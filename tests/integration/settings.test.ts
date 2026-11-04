import { and, asc, eq, inArray } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { AppError } from "@/lib/api-response";
import type { SettingsInput } from "@/lib/validation/tournament";
import { matches, rounds, tournaments } from "@/server/db/schema";
import { createTournament } from "@/server/tournaments/create";
import { nextMexicanoRound } from "@/server/tournaments/flow";
import { updateSettings } from "@/server/tournaments/settings";
import { startTournament } from "@/server/tournaments/start";
import { connectTestDb, truncateAll } from "./test-db";

const { sql, db } = connectTestDb();

const BASE: SettingsInput = {
  name: "Settings",
  date: "2026-11-07",
  courts: 2,
  scoring: { type: "rally", totalPoints: 16 },
};

async function setup(matchType: "americano" | "mexicano" = "americano") {
  const { tournament } = await createTournament(
    db,
    {
      ...BASE,
      matchType,
      players: Array.from({ length: 8 }, (_, i) => `P${i + 1}`),
    },
    { ownerId: null, guestTtlDays: 7 },
  );
  await startTournament(db, tournament.id);
  return tournament.id;
}

async function roundMatches(tournamentId: string, number: number) {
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

async function setRoundStatus(
  tournamentId: string,
  number: number,
  status: "in_progress" | "approved",
) {
  const ids = (await roundMatches(tournamentId, number)).map((m) => m.id);
  await db.update(matches).set({ status, scoreA: 9, scoreB: 7 }).where(inArray(matches.id, ids));
}

async function tournamentRow(id: string) {
  const [row] = await db.select().from(tournaments).where(eq(tournaments.id, id));
  return row!;
}

async function expectError(promise: Promise<unknown>, code: string) {
  const error = await promise.catch((e: unknown) => e);
  expect(error).toBeInstanceOf(AppError);
  expect((error as AppError).code).toBe(code);
}

beforeEach(async () => {
  await truncateAll(sql);
});

afterAll(async () => {
  await sql.end();
});

describe("updateSettings", () => {
  it("renames and moves the date without touching the schedule", async () => {
    const id = await setup();
    const result = await updateSettings(
      db,
      id,
      { ...BASE, name: "Friday Night", date: "2026-11-08" },
      {},
    );
    expect(result.schedule).toBe(null);
    expect(await tournamentRow(id)).toMatchObject({ name: "Friday Night", date: "2026-11-08" });
  });

  it("changes the points of the same scoring type while nothing is in play", async () => {
    const id = await setup();
    await setRoundStatus(id, 1, "approved");
    await updateSettings(db, id, { ...BASE, scoring: { type: "rally", totalPoints: 24 } }, {});
    expect((await tournamentRow(id)).rallyPoints).toBe(24);
  });

  it("refuses a scoring change while a match is in play", async () => {
    const id = await setup();
    await setRoundStatus(id, 1, "in_progress");
    await expectError(
      updateSettings(db, id, { ...BASE, scoring: { type: "rally", totalPoints: 24 } }, {}),
      "INVALID_STATE",
    );
  });

  it("swaps rally for tennis only before any score is in", async () => {
    const id = await setup();
    const tennis = { type: "tennis", mode: "first_to", games: 4, deuce: "golden_point" } as const;
    await updateSettings(db, id, { ...BASE, scoring: tennis }, {});
    expect((await tournamentRow(id)).scoringType).toBe("tennis");

    await setRoundStatus(id, 1, "approved");
    await expectError(updateSettings(db, id, BASE, {}), "INVALID_STATE");
  });

  it("Americano: fewer courts reschedules the rounds that have not started", async () => {
    const id = await setup();
    await setRoundStatus(id, 1, "in_progress");
    const input = { ...BASE, courts: 1 };

    const preview = await updateSettings(db, id, input, { dryRun: true });
    expect(preview.schedule?.fromRound).toBe(2);
    expect(preview.schedule!.rounds.every((r) => r.matches.length === 1)).toBe(true);
    expect((await tournamentRow(id)).courts).toBe(2);

    const saved = await updateSettings(db, id, input, {
      seed: preview.schedule!.seed,
      planHash: preview.schedule!.planHash,
    });
    expect(saved.schedule?.planHash).toBe(preview.schedule!.planHash);
    expect((await tournamentRow(id)).courts).toBe(1);
    expect(await roundMatches(id, 1)).toHaveLength(2);
    expect(await roundMatches(id, 2)).toHaveLength(1);
  });

  it("Americano: refuses a stale preview", async () => {
    const id = await setup();
    const input = { ...BASE, courts: 1 };
    const preview = await updateSettings(db, id, input, { dryRun: true });
    await setRoundStatus(id, 1, "in_progress");
    await expectError(
      updateSettings(db, id, input, {
        seed: preview.schedule!.seed,
        planHash: preview.schedule!.planHash,
      }),
      "VERSION_CONFLICT",
    );
  });

  it("refuses more courts than the active players can fill", async () => {
    const id = await setup();
    await expectError(updateSettings(db, id, { ...BASE, courts: 3 }, {}), "VALIDATION_ERROR");
  });

  it("Mexicano: new courts apply from the next round", async () => {
    const id = await setup("mexicano");
    const result = await updateSettings(db, id, { ...BASE, courts: 1 }, {});
    expect(result.schedule).toBe(null);
    expect(await roundMatches(id, 1)).toHaveLength(2);

    await setRoundStatus(id, 1, "approved");
    await nextMexicanoRound(db, id);
    expect(await roundMatches(id, 2)).toHaveLength(1);
  });
});

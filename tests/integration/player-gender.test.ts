import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { AppError } from "@/lib/api-response";
import { players } from "@/server/db/schema";
import { createTournament } from "@/server/tournaments/create";
import { endTournament } from "@/server/tournaments/flow";
import { setPlayerGender } from "@/server/tournaments/players";
import { changeRoster } from "@/server/tournaments/roster-change";
import { startTournament } from "@/server/tournaments/start";
import { connectTestDb, truncateAll } from "./test-db";

const { sql, db } = connectTestDb();

async function setup() {
  const { tournament } = await createTournament(
    db,
    {
      name: "Gender",
      date: "2026-12-16",
      matchType: "americano",
      courts: 1,
      scoring: { type: "rally", totalPoints: 16 },
      players: [
        { name: "Andi", gender: "m" },
        { name: "Citra", gender: "w" },
        "Budi",
        { name: "Dewi", gender: null },
      ],
    },
    { ownerId: null, guestTtlDays: 7 },
  );
  return tournament.id;
}

async function genderOf(tournamentId: string, name: string) {
  const roster = await db.select().from(players).where(eq(players.tournamentId, tournamentId));
  return roster.find((p) => p.name === name)!;
}

beforeEach(async () => {
  await truncateAll(sql);
});

afterAll(async () => {
  await sql.end();
});

describe("player gender", () => {
  it("is saved on create, with plain names left unset", async () => {
    const id = await setup();
    expect((await genderOf(id, "Andi")).gender).toBe("m");
    expect((await genderOf(id, "Citra")).gender).toBe("w");
    expect((await genderOf(id, "Budi")).gender).toBeNull();
    expect((await genderOf(id, "Dewi")).gender).toBeNull();
  });

  it("can be set and cleared after the start", async () => {
    const id = await setup();
    await startTournament(db, id);
    const budi = await genderOf(id, "Budi");

    await setPlayerGender(db, id, budi.id, "w");
    expect((await genderOf(id, "Budi")).gender).toBe("w");

    await setPlayerGender(db, id, budi.id, null);
    expect((await genderOf(id, "Budi")).gender).toBeNull();
  });

  it("refuses a player from another tournament", async () => {
    const id = await setup();
    const other = await setup();
    const andi = await genderOf(other, "Andi");
    await expect(setPlayerGender(db, id, andi.id, "w")).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("refuses once the tournament has ended", async () => {
    const id = await setup();
    await startTournament(db, id);
    await endTournament(db, id);
    const andi = await genderOf(id, "Andi");
    const error = await setPlayerGender(db, id, andi.id, "w").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AppError);
    expect(error).toMatchObject({ code: "INVALID_STATE" });
  });

  it("is saved for a player added after the start", async () => {
    const id = await setup();
    await startTournament(db, id);
    const change = { action: "add", name: "Eko", gender: "m" } as const;
    const preview = await changeRoster(db, id, change, { dryRun: true });
    await changeRoster(db, id, change, {
      seed: preview.schedule?.seed,
      planHash: preview.schedule?.planHash,
    });
    expect((await genderOf(id, "Eko")).gender).toBe("m");
  });
});

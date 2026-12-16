import { describe, expect, it } from "vitest";
import { rosterChangeSchema, splitPlanOptions, substitutionSchema } from "./match";

const HASH = "a".repeat(64);
const PLAYER = "7f9c2b1e-4d3a-4c5b-9e8f-1a2b3c4d5e6f";

describe("rosterChangeSchema", () => {
  it("accepts add, remove and shuffle with optional preview options", () => {
    expect(rosterChangeSchema.parse({ action: "add", name: "Late" })).toEqual({
      action: "add",
      name: "Late",
    });
    expect(rosterChangeSchema.parse({ action: "remove", playerId: PLAYER, seed: 5 })).toEqual({
      action: "remove",
      playerId: PLAYER,
      seed: 5,
    });
    expect(rosterChangeSchema.parse({ action: "shuffle", seed: 0, planHash: HASH }).action).toBe(
      "shuffle",
    );
  });

  it("takes an optional gender when adding a player", () => {
    expect(rosterChangeSchema.parse({ action: "add", name: "Late", gender: "w" })).toEqual({
      action: "add",
      name: "Late",
      gender: "w",
    });
    expect(rosterChangeSchema.parse({ action: "add", name: "Late", gender: null })).toMatchObject({
      gender: null,
    });
    expect(rosterChangeSchema.safeParse({ action: "add", name: "Late", gender: "x" }).success).toBe(
      false,
    );
  });

  it("rejects unknown actions, a bad plan hash and an out-of-range seed", () => {
    expect(rosterChangeSchema.safeParse({ action: "rename" }).success).toBe(false);
    expect(rosterChangeSchema.safeParse({ action: "shuffle", planHash: "xyz" }).success).toBe(
      false,
    );
    expect(rosterChangeSchema.safeParse({ action: "shuffle", seed: -1 }).success).toBe(false);
    expect(rosterChangeSchema.safeParse({ action: "shuffle", seed: 2 ** 31 }).success).toBe(false);
  });
});

describe("splitPlanOptions", () => {
  it("separates the change from its seed and plan hash", () => {
    const body = substitutionSchema.parse({
      type: "temporary",
      fromRound: 2,
      outPlayerId: PLAYER,
      substitute: { source: "new_player", name: "Sub" },
      seed: 9,
      planHash: HASH,
    });
    expect(splitPlanOptions(body)).toEqual({
      options: { seed: 9, planHash: HASH },
      change: {
        type: "temporary",
        fromRound: 2,
        outPlayerId: PLAYER,
        substitute: { source: "new_player", name: "Sub" },
      },
    });
  });
});

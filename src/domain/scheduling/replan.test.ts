import { describe, expect, it } from "vitest";
import { generateAmericanoSchedule } from "./americano";
import { replanAmericano, type ReplanInput } from "./replan";
import { countSitOuts } from "./sit-outs";
import { expectValidRound, pairKey, partnerCounts, players } from "./test-helpers";
import type { PlannedRound, PlayerId } from "./types";

const fromStart = (ids: readonly PlayerId[]) => ids.map((id) => ({ id, joinedRound: null }));

function replan(input: ReplanInput): PlannedRound[] {
  const result = replanAmericano(input);
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

function fullSchedule(ids: readonly PlayerId[], courts: number, seed = 1): PlannedRound[] {
  const result = generateAmericanoSchedule({ playerIds: ids, courts, seed });
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

function expectAllPairsCovered(rounds: readonly PlannedRound[], ids: readonly PlayerId[]): void {
  const counts = partnerCounts(rounds);
  for (let i = 0; i < ids.length; i += 1) {
    for (let j = i + 1; j < ids.length; j += 1) {
      expect(counts.get(pairKey(ids[i]!, ids[j]!)) ?? 0, `${ids[i]} & ${ids[j]}`).toBeGreaterThan(
        0,
      );
    }
  }
}

const spread = (values: Iterable<number>) => Math.max(...values) - Math.min(...values);

describe("replanAmericano — fixed number of rounds", () => {
  it("returns exactly that many valid rounds, numbered on from startRound", () => {
    const ids = players(10);
    const history = fullSchedule(ids, 2).slice(0, 3);
    const rounds = replan({
      history,
      players: fromStart(ids),
      courts: 2,
      seed: 7,
      startRound: 4,
      leg: 1,
      rounds: 5,
    });
    expect(rounds.map((r) => r.number)).toEqual([4, 5, 6, 7, 8]);
    expect(rounds.every((r) => r.leg === 1)).toBe(true);
    for (const round of rounds) expectValidRound(round, ids);
  });

  it("evens out sit-outs after a bye player stood in for someone", () => {
    // 5 players, 1 court: one sits out per round. In round 1 "p05" (on a bye) replaced "p01".
    const ids = players(5);
    const history: PlannedRound[] = [
      {
        number: 1,
        leg: 1,
        matches: [{ court: 1, teamA: ["p05", "p02"], teamB: ["p03", "p04"] }],
        byes: [],
      },
    ];
    const rounds = replan({
      history,
      players: fromStart(ids),
      courts: 1,
      seed: 3,
      startRound: 2,
      leg: 1,
      rounds: 4,
    });
    // Five rounds in total, so everyone sits out exactly once — p01 already has.
    const total = countSitOuts([...history, ...rounds], fromStart(ids));
    expect(Object.fromEntries(total)).toEqual({ p01: 1, p02: 1, p03: 1, p04: 1, p05: 1 });
    expect(rounds.flatMap((r) => r.byes)).not.toContain("p01");
  });

  it("is deterministic for a seed and changes with another seed (shuffle)", () => {
    const ids = players(8);
    const input = {
      history: [],
      players: fromStart(ids),
      courts: 2,
      startRound: 1,
      leg: 1 as const,
      rounds: 7,
    };
    expect(replan({ ...input, seed: 5 })).toEqual(replan({ ...input, seed: 5 }));
    const variants = new Set(
      [1, 2, 3, 4, 5].map((seed) => JSON.stringify(replan({ ...input, seed }))),
    );
    expect(variants.size).toBeGreaterThan(1);
  });

  it("returns no rounds for a count of zero", () => {
    expect(
      replan({
        history: [],
        players: fromStart(players(4)),
        courts: 1,
        seed: 1,
        startRound: 1,
        leg: 1,
        rounds: 0,
      }),
    ).toEqual([]);
  });
});

describe("replanAmericano — cover", () => {
  it("adds rounds so a late joiner partners every other player", () => {
    const ids = players(8);
    const history = fullSchedule(ids, 2).slice(0, 3);
    const roster = [...fromStart(ids), { id: "late", joinedRound: 4 }];
    const rounds = replan({
      history,
      players: roster,
      courts: 2,
      seed: 2,
      startRound: 4,
      leg: 1,
      rounds: "cover",
    });

    const all = [...ids, "late"];
    for (const round of rounds) expectValidRound(round, all);
    expectAllPairsCovered([...history, ...rounds], all);
    expect(rounds.length).toBeGreaterThan(4); // the original schedule had 4 rounds left
  });

  it("does not chase a late joiner: sit-outs stay even from the round they joined", () => {
    const ids = players(8);
    const history = fullSchedule(ids, 2).slice(0, 3);
    const roster = [...fromStart(ids), { id: "late", joinedRound: 4 }];
    const rounds = replan({
      history,
      players: roster,
      courts: 2,
      seed: 2,
      startRound: 4,
      leg: 1,
      rounds: "cover",
    });
    // Nobody had sat out before round 4, so the new rounds alone must be even.
    expect(spread(countSitOuts(rounds, roster).values())).toBeLessThanOrEqual(1);
  });

  it("drops a removed player and still covers every remaining pair", () => {
    const ids = players(10);
    const history = fullSchedule(ids, 2).slice(0, 4);
    const remaining = ids.filter((id) => id !== "p10");
    const rounds = replan({
      history,
      players: fromStart(remaining),
      courts: 2,
      seed: 4,
      startRound: 5,
      leg: 1,
      rounds: "cover",
    });
    for (const round of rounds) expectValidRound(round, remaining);
    expectAllPairsCovered([...history, ...rounds], remaining);
  });

  it("returns no rounds when every pair has already partnered", () => {
    const ids = players(5);
    const history = fullSchedule(ids, 1);
    expect(
      replan({
        history,
        players: fromStart(ids),
        courts: 1,
        seed: 1,
        startRound: history.length + 1,
        leg: 1,
        rounds: "cover",
      }),
    ).toEqual([]);
  });

  it("counts coverage per leg, so a fresh second leg covers every pair again", () => {
    const ids = players(5);
    const firstLeg = fullSchedule(ids, 1);
    const secondLeg = replan({
      history: firstLeg,
      players: fromStart(ids),
      courts: 1,
      seed: 1,
      startRound: firstLeg.length + 1,
      leg: 2,
      rounds: "cover",
    });
    expect(secondLeg.length).toBeGreaterThan(0);
    expect(secondLeg.every((r) => r.leg === 2)).toBe(true);
    expectAllPairsCovered(secondLeg, ids);
  });
});

describe("replanAmericano — validation", () => {
  const base = {
    history: [],
    players: fromStart(players(4)),
    courts: 1,
    seed: 1,
    startRound: 1,
    leg: 1 as const,
    rounds: 1,
  };

  it("needs at least 4 players", () => {
    const result = replanAmericano({ ...base, players: fromStart(players(3)) });
    expect(result.ok).toBe(false);
  });

  it("rejects a start round below 1 and a negative round count", () => {
    expect(replanAmericano({ ...base, startRound: 0 }).ok).toBe(false);
    expect(replanAmericano({ ...base, rounds: -1 }).ok).toBe(false);
  });
});

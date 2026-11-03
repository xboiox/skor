import { describe, expect, it } from "vitest";
import { selectByes } from "./byes";
import { createRandom } from "./random";

const PLAYERS = ["a", "b", "c", "d", "e", "f"];
const noHistory = { sitOutCounts: new Map<string, number>(), previousByes: new Set<string>() };

describe("selectByes", () => {
  it("returns no byes when the count is zero", () => {
    expect(
      selectByes({ playerIds: PLAYERS, byeCount: 0, ...noHistory, random: createRandom(1) }),
    ).toEqual([]);
  });

  it("returns everyone when the bye count covers all players", () => {
    expect(
      selectByes({ playerIds: ["a", "b"], byeCount: 5, ...noHistory, random: createRandom(1) }),
    ).toEqual(["a", "b"]);
  });

  it("sits out the players who have sat out the least", () => {
    const sitOutCounts = new Map([
      ["a", 0],
      ["b", 1],
      ["c", 0],
      ["d", 1],
      ["e", 1],
      ["f", 1],
    ]);
    const byes = selectByes({
      playerIds: PLAYERS,
      byeCount: 2,
      sitOutCounts,
      previousByes: new Set(),
      random: createRandom(1),
    });
    expect([...byes].sort()).toEqual(["a", "c"]);
  });

  it("avoids back-to-back byes when others are equally due", () => {
    const byes = selectByes({
      playerIds: PLAYERS,
      byeCount: 2,
      sitOutCounts: new Map(),
      previousByes: new Set(["a", "b", "c", "d"]),
      random: createRandom(1),
    });
    expect([...byes].sort()).toEqual(["e", "f"]);
  });

  it("does not chase a late joiner: with no sit-outs yet they are as due as anyone", () => {
    const sitOutCounts = new Map([
      ["a", 1],
      ["b", 1],
      ["c", 1],
      ["d", 1],
      ["new", 0],
    ]);
    const byes = selectByes({
      playerIds: ["a", "b", "c", "d", "new"],
      byeCount: 1,
      sitOutCounts,
      previousByes: new Set(),
      random: createRandom(5),
    });
    expect(byes).toEqual(["new"]);
  });

  it("breaks ties deterministically with the seed", () => {
    const run = (seed: number) =>
      selectByes({ playerIds: PLAYERS, byeCount: 2, ...noHistory, random: createRandom(seed) });
    expect(run(11)).toEqual(run(11));
  });

  it("uses the preference score to choose among equally-due players", () => {
    // Everyone has played the same; the score prefers sitting out "e" and "f".
    const byes = selectByes({
      playerIds: PLAYERS,
      byeCount: 2,
      ...noHistory,
      random: createRandom(1),
      score: (set) => (set.has("e") ? 1 : 0) + (set.has("f") ? 1 : 0),
    });
    expect([...byes].sort()).toEqual(["e", "f"]);
  });

  it("never lets the preference score override fairness", () => {
    const sitOutCounts = new Map([
      ["a", 0],
      ["b", 1],
      ["c", 1],
      ["d", 1],
    ]);
    const byes = selectByes({
      playerIds: ["a", "b", "c", "d"],
      byeCount: 1,
      sitOutCounts,
      previousByes: new Set(),
      random: createRandom(1),
      score: (set) => (set.has("b") ? 100 : 0),
    });
    expect(byes).toEqual(["a"]);
  });
});

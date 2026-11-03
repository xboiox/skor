import { describe, expect, it } from "vitest";
import { countSitOuts } from "./sit-outs";
import type { PlannedRound } from "./types";

const round = (
  number: number,
  matches: [string, string, string, string][],
  byes: string[] = [],
): PlannedRound => ({
  number,
  leg: 1,
  matches: matches.map(([a1, a2, b1, b2], i) => ({
    court: i + 1,
    teamA: [a1, a2],
    teamB: [b1, b2],
  })),
  byes,
});

const fromStart = (...ids: string[]) => ids.map((id) => ({ id, joinedRound: null }));

describe("countSitOuts", () => {
  it("counts the rounds each player spent on a bye", () => {
    const history = [
      round(1, [["a", "b", "c", "d"]], ["e"]),
      round(2, [["a", "e", "c", "d"]], ["b"]),
      round(3, [["b", "e", "c", "d"]], ["a"]),
    ];
    const counts = countSitOuts(history, fromStart("a", "b", "c", "d", "e"));
    expect(Object.fromEntries(counts)).toEqual({ a: 1, b: 1, c: 0, d: 0, e: 1 });
  });

  it("counts a round where a player was replaced for one match as a sit-out", () => {
    // "a" was replaced by "e" (who was on a bye) in round 1: "a" is in neither list.
    const history = [round(1, [["e", "b", "c", "d"]])];
    const counts = countSitOuts(history, fromStart("a", "b", "c", "d", "e"));
    expect(counts.get("a")).toBe(1);
    expect(counts.get("e")).toBe(0);
  });

  it("only counts rounds since a player joined", () => {
    const history = [
      round(1, [["a", "b", "c", "d"]], ["e"]),
      round(2, [["a", "b", "c", "d"]], ["e"]),
      round(3, [["a", "b", "c", "late"]], ["d", "e"]),
    ];
    const counts = countSitOuts(history, [
      ...fromStart("a", "b", "c", "d", "e"),
      { id: "late", joinedRound: 3 },
    ]);
    expect(counts.get("late")).toBe(0);
    expect(counts.get("e")).toBe(3);
    expect(counts.get("d")).toBe(1);
  });

  it("starts everyone at zero without history", () => {
    expect(Object.fromEntries(countSitOuts([], fromStart("a", "b")))).toEqual({ a: 0, b: 0 });
  });
});

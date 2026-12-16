import { describe, expect, it } from "vitest";
import type { TournamentBoard } from "@/server/tournaments/board";
import { parseRoundParam, playerTag, removeBlockedRound, roundInfosOf } from "./edit-players";

const round = (number: number, statuses: string[], players: string[][] = []) => ({
  number,
  status: "pending",
  byes: [],
  matches: statuses.map((status, i) => ({ status, players: players[i] ?? [] })),
});

describe("playerTag", () => {
  it("labels substitutes, late joiners and players who left, as the leaderboard does", () => {
    expect(playerTag({ status: "active", joinedAs: "substitute" })).toBe("Sub");
    // A one-round substitute is withdrawn after their round but is still a Sub.
    expect(playerTag({ status: "withdrawn", joinedAs: "substitute" })).toBe("Sub");
    expect(playerTag({ status: "active", joinedAs: "late" })).toBe("Late");
    expect(playerTag({ status: "withdrawn", joinedAs: null })).toBe("Left");
    expect(playerTag({ status: "withdrawn", joinedAs: "late" })).toBe("Left");
    expect(playerTag({ status: "active", joinedAs: null })).toBe(null);
  });
});

describe("removeBlockedRound", () => {
  const rounds = [
    round(
      1,
      ["approved", "approved"],
      [
        ["a", "b", "c", "d"],
        ["e", "f", "g", "h"],
      ],
    ),
    round(
      2,
      ["in_progress", "scheduled"],
      [
        ["a", "b", "c", "d"],
        ["e", "f", "g", "h"],
      ],
    ),
    round(
      3,
      ["scheduled", "scheduled"],
      [
        ["a", "e", "b", "f"],
        ["c", "g", "d", "h"],
      ],
    ),
  ];

  it("Americano: blocks when the player has an unstarted match in a round already in play", () => {
    expect(removeBlockedRound(rounds, "e", "americano")).toBe(2);
  });

  it("Americano: a match in progress or only untouched rounds ahead do not block", () => {
    expect(removeBlockedRound(rounds, "a", "americano")).toBe(null);
  });

  it("Americano: an untouched current round is reshuffled, so it does not block", () => {
    const fresh = [
      round(
        1,
        ["scheduled", "scheduled"],
        [
          ["a", "b", "c", "d"],
          ["e", "f", "g", "h"],
        ],
      ),
    ];
    expect(removeBlockedRound(fresh, "a", "americano")).toBe(null);
  });

  it("Mexicano: any unstarted match in a created round blocks", () => {
    const mexicano = [
      round(
        1,
        ["scheduled", "approved"],
        [
          ["a", "b", "c", "d"],
          ["e", "f", "g", "h"],
        ],
      ),
    ];
    expect(removeBlockedRound(mexicano, "a", "mexicano")).toBe(1);
    expect(removeBlockedRound(mexicano, "e", "mexicano")).toBe(null);
  });
});

describe("parseRoundParam", () => {
  it("accepts a positive whole number only", () => {
    expect(parseRoundParam("3")).toBe(3);
    expect(parseRoundParam("0")).toBe(null);
    expect(parseRoundParam("3a")).toBe(null);
    expect(parseRoundParam(["3"])).toBe(null);
    expect(parseRoundParam(undefined)).toBe(null);
  });
});

describe("roundInfosOf", () => {
  it("flattens each match to its status and the four players", () => {
    const board = {
      rounds: [
        {
          id: "r1",
          number: 1,
          leg: 1,
          status: "active",
          byes: ["e"],
          matches: [{ status: "scheduled", teamA: ["a", "b"], teamB: ["c", "d"] }],
        },
      ],
    } as unknown as TournamentBoard;
    expect(roundInfosOf(board)).toEqual([
      {
        number: 1,
        status: "active",
        byes: ["e"],
        matches: [{ status: "scheduled", players: ["a", "b", "c", "d"] }],
      },
    ]);
  });
});

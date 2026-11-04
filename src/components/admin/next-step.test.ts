import { describe, expect, it } from "vitest";
import { nextStep } from "./next-step";

const round = (number: number, statuses: string[]) => ({
  number,
  matches: statuses.map((status) => ({ status })),
});

const tournament = (
  matchType: "americano" | "mexicano",
  overrides: Partial<{ status: "draft" | "active" | "finished"; currentLeg: number }> = {},
) => ({ matchType, status: "active" as const, currentLeg: 1, ...overrides });

describe("nextStep", () => {
  it("Mexicano: the next round, ready once every match of the last round is approved", () => {
    const done = [round(1, ["approved", "approved"])];
    const playing = [round(1, ["approved", "submitted"])];
    expect(nextStep(tournament("mexicano"), done)).toEqual({
      kind: "next_round",
      number: 2,
      isReady: true,
      lastRound: 1,
    });
    expect(nextStep(tournament("mexicano"), playing)).toMatchObject({ isReady: false });
  });

  it("Americano leg 1: Repeat only after every round is approved", () => {
    const rounds = [round(1, ["approved"]), round(2, ["approved"])];
    expect(nextStep(tournament("americano"), rounds)).toEqual({ kind: "repeat", rounds: 2 });
    expect(
      nextStep(tournament("americano"), [round(1, ["approved"]), round(2, ["scheduled"])]),
    ).toBe(null);
  });

  it("Americano leg 2: suggests ending once every round is approved", () => {
    const rounds = [round(1, ["approved"]), round(2, ["approved"])];
    expect(nextStep(tournament("americano", { currentLeg: 2 }), rounds)).toEqual({
      kind: "finish",
      rounds: 2,
    });
  });

  it("nothing for a tournament that is not running, or without rounds", () => {
    const rounds = [round(1, ["approved"])];
    expect(nextStep(tournament("americano", { status: "finished" }), rounds)).toBe(null);
    expect(nextStep(tournament("mexicano"), [])).toBe(null);
  });
});

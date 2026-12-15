import { describe, expect, it } from "vitest";
import {
  defaultRoundId,
  roundAriaLabel,
  roundBadge,
  roundPhase,
  roundHasPlayer,
} from "./round-tabs";

type Status = "scheduled" | "in_progress" | "submitted" | "approved";

const round = (
  id: string,
  status: "pending" | "active" | "completed",
  statuses: Status[] = [],
  players: string[][] = [],
) => ({
  id,
  status,
  matches: statuses.map((s, i) => ({
    status: s,
    teamA: [players[i]?.[0] ?? "x", players[i]?.[1] ?? "x"] as const,
    teamB: [players[i]?.[2] ?? "x", players[i]?.[3] ?? "x"] as const,
  })),
});

describe("roundPhase", () => {
  it("maps round status to the label shown after the round number", () => {
    expect(roundPhase(round("r", "completed"))).toBe("finished");
    expect(roundPhase(round("r", "active"))).toBe("now");
    expect(roundPhase(round("r", "pending"))).toBe("upcoming");
  });
});

describe("roundBadge", () => {
  it("marks a running round that still has a match without a final score", () => {
    expect(roundBadge(round("r", "active", ["scheduled", "approved"]))).toBe("needs_score");
    expect(roundBadge(round("r", "active", ["in_progress", "submitted"]))).toBe("needs_score");
  });

  it("marks a running round whose scores all wait for approval", () => {
    expect(roundBadge(round("r", "active", ["submitted", "approved"]))).toBe("awaiting_approval");
  });

  it("has no badge for finished or upcoming rounds", () => {
    expect(roundBadge(round("r", "completed", ["approved"]))).toBe(null);
    expect(roundBadge(round("r", "pending", ["scheduled"]))).toBe(null);
  });

  it("has no badge for a running round that is fully approved", () => {
    expect(roundBadge(round("r", "active", ["approved", "approved"]))).toBe(null);
  });
});

describe("defaultRoundId", () => {
  it("prefers the running round", () => {
    const rounds = [round("1", "completed"), round("2", "active"), round("3", "pending")];
    expect(defaultRoundId(rounds)).toBe("2");
  });

  it("falls back to the first upcoming round, then the last round", () => {
    expect(defaultRoundId([round("1", "completed"), round("2", "pending")])).toBe("2");
    expect(defaultRoundId([round("1", "completed"), round("2", "completed")])).toBe("2");
  });

  it("returns null when there are no rounds", () => {
    expect(defaultRoundId([])).toBe(null);
  });
});

describe("roundHasPlayer", () => {
  it("is true only when the player is on a court in that round", () => {
    const r = round("r", "active", ["scheduled"], [["andi", "budi", "citra", "dewi"]]);
    expect(roundHasPlayer(r, "citra")).toBe(true);
    expect(roundHasPlayer(r, "eka")).toBe(false);
    expect(roundHasPlayer(r, null)).toBe(false);
  });
});

describe("roundAriaLabel", () => {
  it("reads the number, phase, badge and whether you play", () => {
    expect(roundAriaLabel(4, "now", "needs_score", true)).toBe(
      "Round 4, now, needs a score, you play",
    );
    expect(roundAriaLabel(2, "finished", null, false)).toBe("Round 2, finished");
    expect(roundAriaLabel(4, "now", "awaiting_approval", false)).toBe(
      "Round 4, now, awaiting approval",
    );
  });
});

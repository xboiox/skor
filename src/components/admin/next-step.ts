type StepTournament = {
  readonly matchType: "americano" | "mexicano";
  readonly status: "draft" | "active" | "finished";
  readonly currentLeg: number;
};

type StepRound = {
  readonly number: number;
  readonly matches: readonly { readonly status: string }[];
};

export type NextStep =
  | {
      readonly kind: "next_round";
      readonly number: number;
      readonly isReady: boolean;
      readonly lastRound: number;
    }
  | { readonly kind: "repeat"; readonly rounds: number }
  | { readonly kind: "finish"; readonly rounds: number };

const isApproved = (r: StepRound) => r.matches.every((m) => m.status === "approved");

/** What the host can do below the last round: Mexicano's next round, or Americano's Repeat / End. */
export function nextStep(
  tournament: StepTournament,
  rounds: readonly StepRound[],
): NextStep | null {
  const last = rounds.at(-1);
  if (tournament.status !== "active" || !last) return null;

  if (tournament.matchType === "mexicano") {
    return {
      kind: "next_round",
      number: last.number + 1,
      isReady: isApproved(last),
      lastRound: last.number,
    };
  }
  if (!rounds.every(isApproved)) return null;
  return tournament.currentLeg === 1
    ? { kind: "repeat", rounds: rounds.length }
    : { kind: "finish", rounds: rounds.length };
}

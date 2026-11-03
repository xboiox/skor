import type { Result } from "../result";
import { replanAmericano } from "./replan";
import type { PlannedRound, PlayerId, SchedulingError } from "./types";

export type AmericanoInput = {
  readonly playerIds: readonly PlayerId[];
  readonly courts: number;
  readonly seed: number;
};

/**
 * Builds a full Americano schedule in which every pair of players partners at least once —
 * a replan from round 1 with no history (see `replanAmericano`).
 */
export function generateAmericanoSchedule(
  input: AmericanoInput,
): Result<PlannedRound[], SchedulingError> {
  return replanAmericano({
    history: [],
    players: input.playerIds.map((id) => ({ id, joinedRound: null })),
    courts: input.courts,
    seed: input.seed,
    startRound: 1,
    leg: 1,
    rounds: "cover",
  });
}

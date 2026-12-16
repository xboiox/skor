import type { TournamentBoard } from "@/server/tournaments/board";
import type { RoundInfo } from "./replace-options";

type BoardPlayer = TournamentBoard["players"][number];

/** Label beside a name in Edit players, in the leaderboard's order (docs/UI_GUIDELINES.md §5.10). */
export type PlayerTag = "Sub" | "Late" | "Left";

export function playerTag(player: Pick<BoardPlayer, "status" | "joinedAs">): PlayerTag | null {
  if (player.joinedAs === "substitute") return "Sub";
  if (player.status === "withdrawn") return "Left";
  if (player.joinedAs === "late") return "Late";
  return null;
}

const isTouched = (round: RoundInfo) => round.matches.some((m) => m.status !== "scheduled");

/**
 * The round that stops "Leaves the event → Nobody": one the player still has to play that the
 * reshuffle cannot redo. Americano redraws only the untouched rounds at the end; Mexicano keeps
 * every round already created. Mirrors removePlayer on the server, which has the final word.
 */
export function removeBlockedRound(
  rounds: readonly RoundInfo[],
  playerId: string,
  matchType: "americano" | "mexicano",
): number | null {
  let start = (rounds.at(-1)?.number ?? 0) + 1;
  if (matchType === "americano") {
    for (const round of [...rounds].reverse()) {
      if (isTouched(round)) break;
      start = round.number;
    }
  }
  const blocked = rounds.find(
    (r) =>
      r.number < start &&
      r.matches.some((m) => m.status === "scheduled" && m.players.includes(playerId)),
  );
  return blocked?.number ?? null;
}

/** `?round=N` from "Change player" on a round; anything else means no round. */
export function parseRoundParam(value: string | string[] | undefined): number | null {
  if (typeof value !== "string" || !/^\d+$/.test(value)) return null;
  const round = Number(value);
  return round > 0 ? round : null;
}

/** The rounds in the shape the option helpers take. */
export function roundInfosOf(board: TournamentBoard): RoundInfo[] {
  return board.rounds.map((r) => ({
    number: r.number,
    status: r.status,
    byes: r.byes,
    matches: r.matches.map((m) => ({ status: m.status, players: [...m.teamA, ...m.teamB] })),
  }));
}

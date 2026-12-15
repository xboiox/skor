import { MatchCard } from "@/components/play/match-card";
import { MatchRow } from "@/components/play/match-row";
import type { ReactNode } from "react";
import type { BoardRound, TournamentBoard } from "@/server/tournaments/board";
import { roundPhase } from "./round-tabs";

interface RoundPanelProps {
  slug: string;
  round: BoardRound;
  names: ReadonlyMap<string, string>;
  meId: string | null;
  isLinked?: boolean;
}

/** One round's matches: Final results as one-line rows, everything else as full cards. */
export function RoundPanel({ slug, round, names, meId, isLinked = true }: RoundPanelProps) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-bold">
        Round {round.number}
        {round.leg === 2 && <span className="text-muted"> · second leg</span>}
        <span className="text-muted"> · {roundPhase(round)}</span>
      </h2>
      {round.matches.map((match) =>
        match.status === "approved" ? (
          <MatchRow
            key={match.id}
            slug={slug}
            match={match}
            names={names}
            meId={meId}
            isLinked={isLinked}
          />
        ) : (
          <MatchCard
            key={match.id}
            slug={slug}
            match={match}
            names={names}
            meId={meId}
            isLinked={isLinked}
          />
        ),
      )}
      {round.byes.length > 0 && (
        <p className="text-muted text-sm">
          Sitting out: {round.byes.map((id) => names.get(id)).join(", ")}
        </p>
      )}
    </section>
  );
}

/** A RoundPanel per round id, ready for RoundBrowser. */
export function roundPanelsOf(
  board: TournamentBoard,
  meId: string | null,
  isLinked = true,
): Record<string, ReactNode> {
  const names = new Map(board.players.map((p) => [p.id, p.name]));
  return Object.fromEntries(
    board.rounds.map((round) => [
      round.id,
      <RoundPanel
        key={round.id}
        slug={board.tournament.slug}
        round={round}
        names={names}
        meId={meId}
        isLinked={isLinked}
      />,
    ]),
  );
}

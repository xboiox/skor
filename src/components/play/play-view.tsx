"use client";

import { useRouter } from "next/navigation";
import { apiRequest } from "@/lib/api-client";
import type { TournamentBoard } from "@/server/tournaments/board";
import { RoundBrowser } from "@/components/rounds/round-browser";
import { roundPanelsOf } from "@/components/rounds/round-panel";
import { isInMatch, MatchCard } from "./match-card";

interface PlayViewProps {
  board: TournamentBoard;
  meId: string;
}

/** Match list for one player: their next match pinned on top, then the round buttons. */
export function PlayView({ board, meId }: PlayViewProps) {
  const router = useRouter();
  const { slug } = board.tournament;
  const names = new Map(board.players.map((p) => [p.id, p.name]));

  const myNext = board.rounds
    .filter((r) => r.status !== "completed")
    .flatMap((r) => r.matches.map((m) => ({ round: r.number, match: m })))
    .find(({ match }) => match.status !== "approved" && isInMatch(match, meId));

  async function forgetMe() {
    await apiRequest(`/api/t/${slug}/identity`, { method: "DELETE" });
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <p className="font-semibold">
          You: <span className="text-primary">{names.get(meId)}</span>
        </p>
        <button
          type="button"
          onClick={forgetMe}
          className="text-primary min-h-12 px-2 font-semibold"
        >
          Not you?
        </button>
      </div>

      {myNext && (
        <section className="flex flex-col gap-2">
          <h2 className="font-bold">Your next match · Round {myNext.round}</h2>
          <MatchCard slug={slug} match={myNext.match} names={names} meId={meId} />
        </section>
      )}

      <RoundBrowser rounds={board.rounds} meId={meId} panels={roundPanelsOf(board, meId)} />
    </div>
  );
}

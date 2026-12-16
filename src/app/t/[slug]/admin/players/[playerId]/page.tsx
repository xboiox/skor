import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminSubpage, loadRunningBoard } from "@/components/admin/admin-subpage";
import { parseRoundParam } from "@/components/admin/edit-players";
import { GenderCard } from "@/components/admin/gender-card";
import { PlayerChangeForm } from "@/components/admin/player-change-form";
import { GenderMark } from "@/components/ui/gender";

export const metadata: Metadata = { title: "Edit player", robots: { index: false } };

/** One player in Edit players: misses one round, or leaves the event. */
export default async function EditPlayerPage({
  params,
  searchParams,
}: PageProps<"/t/[slug]/admin/players/[playerId]">) {
  const { slug, playerId } = await params;
  const round = parseRoundParam((await searchParams).round);
  const board = await loadRunningBoard(slug);
  const playersHref = `/t/${slug}/admin/players`;
  const player = board.players.find((p) => p.id === playerId);
  // Unknown ids and players who already left have nothing to change here.
  if (!player || player.status !== "active") redirect(playersHref);

  return (
    <AdminSubpage
      slug={slug}
      title={player.name}
      titleIcon={player.gender && <GenderMark gender={player.gender} className="size-7" />}
      backHref={round === null ? playersHref : `${playersHref}?round=${round}`}
    >
      <GenderCard
        tournamentId={board.tournament.id}
        player={{ id: player.id, name: player.name, gender: player.gender }}
      />
      <PlayerChangeForm
        board={board}
        player={{ id: player.id, name: player.name }}
        initialRound={round}
        doneHref={playersHref}
      />
    </AdminSubpage>
  );
}

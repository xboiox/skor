import type { Metadata } from "next";
import Link from "next/link";
import { AdminSubpage, loadRunningBoard } from "@/components/admin/admin-subpage";
import { parseRoundParam, roundInfosOf } from "@/components/admin/edit-players";
import { PlayerList } from "@/components/admin/player-list";
import { playersInRound } from "@/components/admin/replace-options";
import { SECONDARY_BUTTON_CLASS } from "@/components/ui/styles";

export const metadata: Metadata = { title: "Edit players", robots: { index: false } };

/** Edit players (docs/UI_GUIDELINES.md §5.10); `?round=N` comes from "Change player" on a round. */
export default async function EditPlayersPage({
  params,
  searchParams,
}: PageProps<"/t/[slug]/admin/players">) {
  const { slug } = await params;
  const round = parseRoundParam((await searchParams).round);
  const board = await loadRunningBoard(slug);
  const players =
    round === null ? board.players : playersInRound(roundInfosOf(board), round, board.players);

  return (
    <AdminSubpage
      slug={slug}
      title={round === null ? "Edit players" : `Who can't play in round ${round}?`}
      backLabel="Done"
    >
      <p className="text-muted -mt-4">
        {round === null
          ? "Tap a player to change their games or set their gender."
          : `Only players on a court in round ${round}.`}
      </p>
      {round === null && (
        <Link href={`/t/${slug}/admin/players/new`} className={SECONDARY_BUTTON_CLASS}>
          + Add player
        </Link>
      )}
      {players.length > 0 ? (
        <PlayerList slug={slug} players={players} round={round} />
      ) : (
        <p className="text-muted">Nobody in round {round} can be changed any more.</p>
      )}
    </AdminSubpage>
  );
}

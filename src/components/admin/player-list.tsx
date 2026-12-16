import Link from "next/link";
import { GenderMark } from "@/components/ui/gender";
import type { TournamentBoard } from "@/server/tournaments/board";
import { playerTag } from "./edit-players";

interface PlayerListProps {
  slug: string;
  players: readonly TournamentBoard["players"][number][];
  /** From "Change player" on a round: carried to the player page. */
  round: number | null;
}

/** Edit players: active players open their page; the rest (left, one-round subs) are shown only. */
export function PlayerList({ slug, players, round }: PlayerListProps) {
  const query = round === null ? "" : `?round=${round}`;
  // Without any gender set, no empty crown slot pushes the names right.
  const hasGenders = players.some((p) => p.gender);
  return (
    <ul className="border-border bg-surface divide-border flex flex-col divide-y overflow-hidden rounded-xl border">
      {players.map((player) => {
        const tag = playerTag(player);
        return (
          <li key={player.id}>
            {player.status !== "active" ? (
              <div className="text-muted flex min-h-13 items-center gap-2.5 px-4 text-lg font-medium opacity-75">
                {hasGenders && <GenderMark gender={player.gender} className="size-5" />}
                <span className={`flex-1 ${tag === "Left" ? "line-through" : ""}`}>
                  {player.name}
                </span>
                {tag && <Tag label={tag} isDashed />}
              </div>
            ) : (
              <Link
                href={`/t/${slug}/admin/players/${player.id}${query}`}
                className="flex min-h-13 items-center gap-2.5 px-4 text-lg font-semibold"
              >
                {hasGenders && <GenderMark gender={player.gender} className="size-5" />}
                <span className="flex-1">{player.name}</span>
                {tag && <Tag label={tag} />}
                <svg viewBox="0 0 16 16" aria-hidden="true" className="text-muted size-4 shrink-0">
                  <path
                    d="M6 3l5 5-5 5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function Tag({ label, isDashed = false }: { label: string; isDashed?: boolean }) {
  return (
    <span
      className={`text-muted rounded-full border px-2 py-0.5 text-sm font-semibold ${isDashed ? "border-muted/50 border-dashed" : "border-border"}`}
    >
      {label}
    </span>
  );
}

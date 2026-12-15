import type { MatchView } from "@/server/matches/view";
import { isInMatch, MatchLink, teamName } from "./match-card";

interface MatchRowProps {
  slug: string;
  match: MatchView;
  names: ReadonlyMap<string, string>;
  meId: string | null;
  isLinked?: boolean;
}

const WINNER = "text-foreground font-extrabold";
const LOSER = "text-muted font-medium";
const LEVEL = "text-foreground font-semibold";

/** One-line result for a Final match (docs/UI_GUIDELINES.md §5.9); the winner is bold. */
export function MatchRow({ slug, match, names, meId, isLinked = true }: MatchRowProps) {
  const isMine = isInMatch(match, meId);
  const toneA = match.scoreA > match.scoreB ? WINNER : match.scoreA < match.scoreB ? LOSER : LEVEL;
  const toneB = match.scoreB > match.scoreA ? WINNER : match.scoreB < match.scoreA ? LOSER : LEVEL;

  const className = `bg-surface grid min-h-13 grid-cols-[auto_minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 rounded-xl border px-3 py-1.5 ${isMine ? "border-primary border-2" : "border-border"}`;
  return (
    <MatchLink slug={slug} matchId={match.id} isLinked={isLinked} className={className}>
      <span className="text-muted text-sm font-semibold">
        <span aria-hidden="true">Ct {match.court}</span>
        <span className="sr-only">Court {match.court}, final:</span>
      </span>
      <span className={`text-[0.9375rem] leading-tight ${toneA}`}>
        {teamName(match.teamA, names)}
      </span>
      <span className="tabular text-lg font-extrabold whitespace-nowrap">
        {match.scoreA}–{match.scoreB}
      </span>
      <span className={`text-right text-[0.9375rem] leading-tight ${toneB}`}>
        {teamName(match.teamB, names)}
      </span>
    </MatchLink>
  );
}

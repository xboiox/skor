import type { ReactNode } from "react";
import type { SchedulePreview } from "@/server/tournaments/schedule-plan";

interface SchedulePreviewCardProps {
  summary: ReactNode;
  note?: string;
  schedule: SchedulePreview | null;
  /** Names to highlight, e.g. the player who joins or stands in. */
  highlight?: readonly string[];
}

/** The change in one sentence, then the upcoming rounds as they will be saved (Americano). */
export function SchedulePreviewCard({
  summary,
  note,
  schedule,
  highlight = [],
}: SchedulePreviewCardProps) {
  const mark = (name: string) =>
    highlight.includes(name) ? (
      <mark className="bg-accent text-accent-foreground rounded px-1">{name}</mark>
    ) : (
      name
    );
  const pair = (names: readonly [string, string]) => (
    <>
      {mark(names[0])} / {mark(names[1])}
    </>
  );

  return (
    <section
      role="status"
      aria-live="polite"
      className="border-primary bg-surface flex flex-col gap-3 rounded-xl border-2 p-4"
    >
      <p className="font-bold">{summary}</p>
      {note && <p className="text-muted text-sm">{note}</p>}
      {schedule && schedule.rounds.length > 0 && (
        <>
          <p className="text-muted text-sm font-semibold">
            Rounds left: <span className="tabular">{schedule.roundsBefore}</span> →{" "}
            <span className="tabular text-foreground">{schedule.rounds.length}</span>
          </p>
          <ol aria-label="Upcoming rounds" className="flex flex-col gap-2">
            {schedule.rounds.map((round) => (
              <li key={round.number} className="border-border rounded-xl border p-3 text-sm">
                <p className="font-semibold">Round {round.number}</p>
                <ul className="flex flex-col gap-1">
                  {round.matches.map((match) => (
                    <li key={match.court}>
                      <span className="text-muted">Court {match.court} · </span>
                      {pair(match.teamA)} <span className="text-muted">vs</span> {pair(match.teamB)}
                    </li>
                  ))}
                </ul>
                {round.byes.length > 0 && (
                  <p className="text-muted">
                    Sitting out:{" "}
                    {round.byes.map((name, i) => (
                      <span key={name}>
                        {i > 0 && ", "}
                        {mark(name)}
                      </span>
                    ))}
                  </p>
                )}
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}

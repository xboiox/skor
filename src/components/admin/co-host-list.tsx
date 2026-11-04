"use client";

import { useState } from "react";
import { LinkCard } from "@/components/share/link-card";
import { FieldError } from "@/components/ui/field-error";
import { useHydrated } from "@/hooks/use-hydrated";
import { useHostAction } from "./use-host-action";

export type CoHostLink = {
  readonly playerId: string;
  readonly url: string | null;
  readonly qrSvg?: string;
};

interface CoHostListProps {
  tournamentId: string;
  tournamentName: string;
  players: readonly { id: string; name: string }[];
  coHosts: readonly CoHostLink[];
}

/** Checklist of active players; each checked one gets a personal admin link to send them. */
export function CoHostList({ tournamentId, tournamentName, players, coHosts }: CoHostListProps) {
  const isHydrated = useHydrated();
  const { run, error, busyKey, isBusy } = useHostAction();
  const linkOf = new Map(coHosts.map((c) => [c.playerId, c]));
  // Ticks show at once; a failed change puts the box back.
  const [ticked, setTicked] = useState<Readonly<Record<string, boolean>>>({});
  const isTicked = (playerId: string) => ticked[playerId] ?? linkOf.has(playerId);

  async function toggle(playerId: string) {
    const next = !isTicked(playerId);
    setTicked((current) => ({ ...current, [playerId]: next }));
    const url = `/api/tournaments/${tournamentId}/cohosts/${playerId}`;
    if (!(await run(playerId, url, next ? "PUT" : "DELETE"))) {
      setTicked((current) => ({ ...current, [playerId]: !next }));
    }
  }

  return (
    <section className="flex flex-col gap-3">
      <div>
        <h2 className="font-bold">Co-hosts</h2>
        <p className="text-muted text-sm">
          Players you tick get their own admin link. It opens Admin on their phone as that player,
          with the same controls as you (except Reset link). Untick to take it back.
        </p>
      </div>
      <FieldError message={error ?? undefined} />
      <ul className="flex flex-col gap-2">
        {players.map((player) => {
          return (
            <li key={player.id}>
              <label className="border-border bg-surface flex min-h-12 items-center gap-3 rounded-xl border px-4 font-semibold">
                <input
                  type="checkbox"
                  checked={isTicked(player.id)}
                  disabled={!isHydrated || isBusy}
                  onChange={() => toggle(player.id)}
                  className="accent-primary size-6"
                />
                <span className="flex-1">{player.name}</span>
                {busyKey === player.id && <span className="text-muted text-sm">Saving…</span>}
              </label>
            </li>
          );
        })}
      </ul>

      {players
        .filter((player) => isTicked(player.id) && linkOf.get(player.id)?.url)
        .map((player) => {
          const link = linkOf.get(player.id)!;
          return (
            <LinkCard
              key={player.id}
              title={`${player.name}'s admin link`}
              description={`Send this to ${player.name} only. It signs them in as ${player.name} with host controls.`}
              url={link.url!}
              shareText={`${tournamentName} — your co-host link`}
              qrSvg={link.qrSvg}
            />
          );
        })}
    </section>
  );
}

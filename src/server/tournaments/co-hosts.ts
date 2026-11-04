import { and, eq } from "drizzle-orm";
import { AppError } from "@/lib/api-response";
import {
  grantCoHostToken,
  resetAdminToken,
  revokeCoHostToken,
} from "@/server/access/access-repository";
import type { HostAccess } from "@/server/access/guards";
import type { Database } from "@/server/db/client";
import { players } from "@/server/db/schema";

/** Makes an active player a co-host and returns their personal admin token. */
export async function addCoHost(
  db: Database,
  tournamentId: string,
  playerId: string,
): Promise<string> {
  const [player] = await db
    .select({ status: players.status })
    .from(players)
    .where(and(eq(players.id, playerId), eq(players.tournamentId, tournamentId)))
    .limit(1);
  if (!player) throw new AppError("NOT_FOUND", "Player not found.");
  if (player.status !== "active") {
    throw new AppError("VALIDATION_ERROR", "Only players still in the tournament can be co-hosts.");
  }
  return grantCoHostToken(db, tournamentId, playerId);
}

export async function removeCoHost(
  db: Database,
  tournamentId: string,
  playerId: string,
): Promise<void> {
  await revokeCoHostToken(db, tournamentId, playerId);
}

/** Reset link is for the host only: a co-host could otherwise lock the host out of Admin. */
export async function resetAdminLink(
  db: Database,
  tournamentId: string,
  host: HostAccess,
): Promise<string> {
  if (host.coHostPlayerId) {
    throw new AppError("FORBIDDEN", "Only the host can reset the admin link.");
  }
  return resetAdminToken(db, tournamentId);
}

import { and, asc, eq, isNotNull, isNull, or } from "drizzle-orm";
import type { Database, Executor } from "@/server/db/client";
import { accessTokens, players, tournaments } from "@/server/db/schema";
import { isLive, type TournamentRef } from "@/server/tournaments/repository";
import { getEnv } from "@/server/env";
import { decryptToken, encryptToken } from "./token-crypto";
import { generateToken, hashToken, type AccessRole } from "./tokens";

export type IssuedTokens = { readonly admin: string; readonly player: string };

/** A verified link: its tournament, and the co-host it belongs to (personal admin links only). */
export type VerifiedToken = TournamentRef & { readonly coHostPlayerId: string | null };

function storedValues(token: string, secret: string) {
  return { tokenHash: hashToken(token), tokenCiphertext: encryptToken(token, secret) };
}

/** Upserts the tournament-wide link of `role` (not a co-host's) and returns the new token. */
async function rotateSharedToken(
  db: Executor,
  tournamentId: string,
  role: AccessRole,
  secret: string,
): Promise<string> {
  const token = generateToken();
  const values = { ...storedValues(token, secret), createdAt: new Date() };
  await db
    .insert(accessTokens)
    .values({ tournamentId, role, ...values })
    .onConflictDoUpdate({
      target: [accessTokens.tournamentId, accessTokens.role],
      targetWhere: isNull(accessTokens.playerId),
      set: values,
    });
  return token;
}

/**
 * Creates (or rotates) the admin and player links and returns their tokens. Both are looked up
 * by hash and also kept encrypted, so the share pages can show them again.
 */
export async function issueAccessTokens(
  db: Executor,
  tournamentId: string,
  secret: string = getEnv().AUTH_SECRET,
): Promise<IssuedTokens> {
  return {
    admin: await rotateSharedToken(db, tournamentId, "admin", secret),
    player: await rotateSharedToken(db, tournamentId, "player", secret),
  };
}

/** Reset link: a new admin link; the old one stops working. Co-host links are unchanged. */
export async function resetAdminToken(
  db: Executor,
  tournamentId: string,
  secret: string = getEnv().AUTH_SECRET,
): Promise<string> {
  return rotateSharedToken(db, tournamentId, "admin", secret);
}

/**
 * The tournament-wide token of `role`, or null: unknown tournament, an admin link issued before
 * links were stored encrypted, or AUTH_SECRET changed since it was issued.
 */
export async function getSharedToken(
  db: Database,
  tournamentId: string,
  role: AccessRole,
  secret: string = getEnv().AUTH_SECRET,
): Promise<string | null> {
  const [row] = await db
    .select({ ciphertext: accessTokens.tokenCiphertext })
    .from(accessTokens)
    .where(
      and(
        eq(accessTokens.tournamentId, tournamentId),
        eq(accessTokens.role, role),
        isNull(accessTokens.playerId),
      ),
    )
    .limit(1);
  return row?.ciphertext ? decryptToken(row.ciphertext, secret) : null;
}

export async function getPlayerToken(
  db: Database,
  tournamentId: string,
  secret: string = getEnv().AUTH_SECRET,
): Promise<string | null> {
  return getSharedToken(db, tournamentId, "player", secret);
}

/** Co-hosts of a tournament with their personal admin token (null if it can't be decrypted). */
export async function listCoHostTokens(
  db: Database,
  tournamentId: string,
  secret: string = getEnv().AUTH_SECRET,
): Promise<{ playerId: string; token: string | null }[]> {
  const rows = await db
    .select({ playerId: accessTokens.playerId, ciphertext: accessTokens.tokenCiphertext })
    .from(accessTokens)
    .where(and(eq(accessTokens.tournamentId, tournamentId), isNotNull(accessTokens.playerId)))
    .orderBy(asc(accessTokens.createdAt));
  return rows.map((row) => ({
    playerId: row.playerId!,
    token: row.ciphertext ? decryptToken(row.ciphertext, secret) : null,
  }));
}

/** Makes a player a co-host (idempotent) and returns their personal admin token. */
export async function grantCoHostToken(
  db: Database,
  tournamentId: string,
  playerId: string,
  secret: string = getEnv().AUTH_SECRET,
): Promise<string> {
  const existing = (await listCoHostTokens(db, tournamentId, secret)).find(
    (c) => c.playerId === playerId,
  );
  if (existing?.token) return existing.token;

  const token = generateToken();
  const values = { ...storedValues(token, secret), createdAt: new Date() };
  await db
    .insert(accessTokens)
    .values({ tournamentId, role: "admin", playerId, ...values })
    .onConflictDoUpdate({
      target: accessTokens.playerId,
      targetWhere: isNotNull(accessTokens.playerId),
      set: values,
    });
  return token;
}

/** Revokes a co-host's personal admin link; they stay a player. */
export async function revokeCoHostToken(
  db: Database,
  tournamentId: string,
  playerId: string,
): Promise<void> {
  await db
    .delete(accessTokens)
    .where(and(eq(accessTokens.tournamentId, tournamentId), eq(accessTokens.playerId, playerId)));
}

/** A co-host link is valid only while its player is still active. */
export async function verifyAccessToken(
  db: Database,
  slug: string,
  role: AccessRole,
  token: string,
): Promise<VerifiedToken | null> {
  const [row] = await db
    .select({
      id: tournaments.id,
      slug: tournaments.slug,
      ownerId: tournaments.ownerId,
      expiresAt: tournaments.expiresAt,
      coHostPlayerId: accessTokens.playerId,
    })
    .from(accessTokens)
    .innerJoin(tournaments, eq(tournaments.id, accessTokens.tournamentId))
    .leftJoin(players, eq(players.id, accessTokens.playerId))
    .where(
      and(
        eq(tournaments.slug, slug),
        eq(accessTokens.role, role),
        eq(accessTokens.tokenHash, hashToken(token)),
        or(isNull(accessTokens.playerId), eq(players.status, "active")),
        isLive(),
      ),
    )
    .limit(1);
  return row ?? null;
}

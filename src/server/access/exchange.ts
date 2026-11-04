import { z } from "zod";
import type { Database } from "@/server/db/client";
import { getPlayerToken, verifyAccessToken } from "./access-repository";
import {
  accessCookieName,
  accessCookieOptions,
  identityCookieName,
  type AccessRole,
  type CookieOptions,
} from "./tokens";

const linkSchema = z.object({
  slug: z.string().min(1).max(64),
  role: z.enum(["admin", "player"]),
  token: z.string().min(1).max(128),
});

const LANDING: Record<AccessRole, string> = { admin: "admin", player: "play" };

export type AccessCookie = {
  readonly name: string;
  readonly value: string;
  readonly options: CookieOptions;
};

export type AccessExchange = {
  readonly redirectTo: string;
  /** The link's own cookie first; a co-host link adds the player link and "I am …". */
  readonly cookies: readonly AccessCookie[];
};

/**
 * Verifies a shared link (`/t/{slug}/enter/{role}?k=token`). On success the token moves into an
 * httpOnly cookie and the browser is sent to a URL without it, so it never sits in history.
 * A co-host's personal link also opens the player link and chooses them in "I am …", so they
 * stay a player when their co-host rights are revoked.
 */
export async function exchangeAccessLink(
  db: Database,
  input: { slug: string; role: string; token: string; isSecure: boolean },
): Promise<AccessExchange | null> {
  const parsed = linkSchema.safeParse(input);
  if (!parsed.success) return null;
  const { slug, role, token } = parsed.data;

  const tournament = await verifyAccessToken(db, slug, role, token);
  if (!tournament) return null;

  const options = accessCookieOptions({
    expiresAt: tournament.expiresAt,
    isSecure: input.isSecure,
  });
  const cookies: AccessCookie[] = [
    { name: accessCookieName(role, tournament.slug), value: token, options },
  ];
  if (tournament.coHostPlayerId) {
    const playerToken = await getPlayerToken(db, tournament.id);
    if (playerToken) {
      cookies.push({
        name: accessCookieName("player", tournament.slug),
        value: playerToken,
        options,
      });
    }
    cookies.push({
      name: identityCookieName(tournament.slug),
      value: tournament.coHostPlayerId,
      options,
    });
  }
  return { redirectTo: `/t/${tournament.slug}/${LANDING[role]}`, cookies };
}

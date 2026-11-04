import { ok } from "@/lib/api-response";
import { getEnv } from "@/server/env";
import { loadHostTournament, parseId } from "@/server/http/request-context";
import { withErrorHandling } from "@/server/http/route-handler";
import { assertSameOrigin } from "@/server/http/same-origin";
import { addCoHost, removeCoHost } from "@/server/tournaments/co-hosts";
import { tournamentLinks } from "@/server/tournaments/links";

export const dynamic = "force-dynamic";

type Context = RouteContext<"/api/tournaments/[id]/cohosts/[playerId]">;

/** Makes the player a co-host; returns their personal admin link. */
export const PUT = withErrorHandling(async (request: Request, { params }: Context) => {
  const { APP_URL } = getEnv();
  assertSameOrigin(request, APP_URL);
  const { id, playerId } = await params;
  const { ctx, tournament } = await loadHostTournament(id);
  const token = await addCoHost(ctx.db, tournament.id, parseId(playerId, "Player"));
  const { admin } = tournamentLinks(APP_URL, tournament.slug, { admin: token, player: null });
  return ok({ url: admin });
});

/** Revokes the player's co-host rights; they stay a player. */
export const DELETE = withErrorHandling(async (request: Request, { params }: Context) => {
  assertSameOrigin(request, getEnv().APP_URL);
  const { id, playerId } = await params;
  const { ctx, tournament } = await loadHostTournament(id);
  await removeCoHost(ctx.db, tournament.id, parseId(playerId, "Player"));
  return ok({ removed: true });
});

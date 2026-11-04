import { NextResponse } from "next/server";
import type { ApiResponse } from "@/lib/api-response";
import { accessCookieName, accessCookieOptions } from "@/server/access/tokens";
import { getEnv } from "@/server/env";
import { loadHostTournament } from "@/server/http/request-context";
import { withErrorHandling } from "@/server/http/route-handler";
import { assertSameOrigin } from "@/server/http/same-origin";
import { resetAdminLink } from "@/server/tournaments/co-hosts";
import { tournamentLinks } from "@/server/tournaments/links";

export const dynamic = "force-dynamic";

/**
 * Replaces the admin link (the old one stops working). This device gets the new link's cookie,
 * so a guest host who signed in with the old link keeps access.
 */
export const POST = withErrorHandling(
  async (request: Request, { params }: RouteContext<"/api/tournaments/[id]/admin-link/reset">) => {
    const { APP_URL } = getEnv();
    assertSameOrigin(request, APP_URL);
    const { ctx, tournament, host } = await loadHostTournament((await params).id);
    const token = await resetAdminLink(ctx.db, tournament.id, host);
    const { admin } = tournamentLinks(APP_URL, tournament.slug, { admin: token, player: null });

    const body: ApiResponse<{ url: string | null }> = {
      success: true,
      data: { url: admin },
      error: null,
    };
    const response = NextResponse.json(body);
    response.cookies.set(
      accessCookieName("admin", tournament.slug),
      token,
      accessCookieOptions({
        expiresAt: tournament.expiresAt,
        isSecure: APP_URL.startsWith("https://"),
      }),
    );
    return response;
  },
);

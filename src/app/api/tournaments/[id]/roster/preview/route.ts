import { ok } from "@/lib/api-response";
import { rosterChangeSchema, splitPlanOptions } from "@/lib/validation/match";
import { getEnv } from "@/server/env";
import { loadHostTournament, readJson } from "@/server/http/request-context";
import { withErrorHandling } from "@/server/http/route-handler";
import { assertSameOriginJson } from "@/server/http/same-origin";
import { changeRoster } from "@/server/tournaments/roster-change";

export const dynamic = "force-dynamic";

/** The upcoming rounds after a roster change, without saving. No seed → a new shuffle. */
export const POST = withErrorHandling(
  async (request: Request, { params }: RouteContext<"/api/tournaments/[id]/roster/preview">) => {
    assertSameOriginJson(request, getEnv().APP_URL);
    const { change, options } = splitPlanOptions(rosterChangeSchema.parse(await readJson(request)));
    const { ctx, tournament } = await loadHostTournament((await params).id);
    return ok(
      await changeRoster(ctx.db, tournament.id, change, { seed: options.seed, dryRun: true }),
    );
  },
);

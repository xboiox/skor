import { ok } from "@/lib/api-response";
import { settingsChangeSchema, splitPlanOptions } from "@/lib/validation/match";
import { getEnv } from "@/server/env";
import { loadHostTournament, readJson } from "@/server/http/request-context";
import { withErrorHandling } from "@/server/http/route-handler";
import { assertSameOriginJson } from "@/server/http/same-origin";
import { updateSettings } from "@/server/tournaments/settings";

export const dynamic = "force-dynamic";

/** The upcoming rounds after an Edit tournament change, without saving. No seed → a new shuffle. */
export const POST = withErrorHandling(
  async (request: Request, { params }: RouteContext<"/api/tournaments/[id]/settings/preview">) => {
    assertSameOriginJson(request, getEnv().APP_URL);
    const { change, options } = splitPlanOptions(
      settingsChangeSchema.parse(await readJson(request)),
    );
    const { ctx, tournament } = await loadHostTournament((await params).id);
    return ok(
      await updateSettings(ctx.db, tournament.id, change, { seed: options.seed, dryRun: true }),
    );
  },
);

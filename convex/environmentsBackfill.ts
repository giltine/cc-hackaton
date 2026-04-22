/**
 * ONE-TIME MIGRATION — giltine/cc#165.
 * Run once after deploy: `bunx convex run environmentsBackfill:backfillDokployTarget`.
 * Idempotent.
 *
 * Sets `dokployTarget: "giltine"` on any environment row that lacks it, so
 * presas's multi-target client map (giltine/presas #153) can resolve every
 * row unambiguously. After this runs, the follow-up chore can flip the
 * schema field from optional to required.
 */

import { v } from "convex/values";
import { internalMutation } from "./_generated/server";

export const backfillDokployTarget = internalMutation({
  args: {},
  returns: v.object({ updated: v.number() }),
  handler: async (ctx) => {
    let updated = 0;
    for await (const row of ctx.db.query("environments")) {
      if (row.dokployTarget === undefined) {
        await ctx.db.patch(row._id, { dokployTarget: "giltine" });
        updated += 1;
      }
    }
    return { updated };
  },
});

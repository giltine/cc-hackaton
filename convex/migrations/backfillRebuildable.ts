/**
 * ONE-TIME MIGRATION — giltine/cc#70.
 * Run once after deploy: `bunx convex run migrations/backfillRebuildable:run`.
 * Idempotent.
 *
 * Sets `rebuildable: true` on the tool projects stampas knows how to rebuild.
 * Stampas's hardcoded list in `runner.go` `HandleRebuild` stays authoritative;
 * this field just lets cc's UI know where to show the Rebuild button.
 */

import { internalMutation } from "../_generated/server";
import { v } from "convex/values";

export const run = internalMutation({
  args: {},
  returns: v.object({
    updated: v.number(),
  }),
  handler: async (ctx) => {
    const targets = [
      { org: "giltine", repo: "stampas" },
      { org: "giltine", repo: "vairas" },
      { org: "giltine", repo: "presas" },
    ] as const;
    let updated = 0;
    for (const t of targets) {
      const p = await ctx.db
        .query("projects")
        .withIndex("by_org_repo", (q) => q.eq("org", t.org).eq("repo", t.repo))
        .unique();
      if (p && !p.rebuildable) {
        await ctx.db.patch(p._id, {
          rebuildable: true,
          updatedAt: Date.now(),
        });
        updated++;
      }
    }
    return { updated };
  },
});

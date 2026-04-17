import { v } from "convex/values";
import { query } from "./_generated/server";

export const getByOrgRepo = query({
  args: { org: v.string(), repo: v.string() },
  handler: async (ctx, { org, repo }) => {
    return await ctx.db
      .query("projects")
      .withIndex("by_org_repo", (q) => q.eq("org", org).eq("repo", repo))
      .first();
  },
});

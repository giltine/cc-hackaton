import { v } from "convex/values";
import { query, mutation } from "./_generated/server";

export const getById = query({
  args: { id: v.id("projects") },
  handler: async (ctx, { id }) => {
    return await ctx.db.get(id);
  },
});

export const getByOrgRepo = query({
  args: { org: v.string(), repo: v.string() },
  handler: async (ctx, { org, repo }) => {
    return await ctx.db
      .query("projects")
      .withIndex("by_org_repo", (q) => q.eq("org", org).eq("repo", repo))
      .first();
  },
});

export const ensureByOrgRepo = mutation({
  args: { org: v.string(), repo: v.string() },
  returns: v.id("projects"),
  handler: async (ctx, { org, repo }) => {
    const existing = await ctx.db
      .query("projects")
      .withIndex("by_org_repo", (q) => q.eq("org", org).eq("repo", repo))
      .first();
    if (existing) return existing._id;
    const now = Date.now();
    return await ctx.db.insert("projects", {
      org,
      repo,
      displayName: `${org}/${repo}`,
      hasDokploy: false,
      createdAt: now,
      updatedAt: now,
    });
  },
});

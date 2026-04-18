import { v } from "convex/values";
import { mutation, query } from "./_generated/server";

export const getByOrgRepo = query({
  args: { org: v.string(), repo: v.string() },
  handler: async (ctx, { org, repo }) => {
    return await ctx.db
      .query("projects")
      .withIndex("by_org_repo", (q) => q.eq("org", org).eq("repo", repo))
      .first();
  },
});

export const listByOrg = query({
  args: { org: v.string() },
  handler: async (ctx, { org }) => {
    const projects = await ctx.db
      .query("projects")
      .withIndex("by_org_repo", (q) => q.eq("org", org))
      .collect();
    return projects.sort((a, b) => a.displayName.localeCompare(b.displayName));
  },
});

export const create = mutation({
  args: {
    org: v.string(),
    repo: v.string(),
    displayName: v.string(),
  },
  handler: async (ctx, { org, repo, displayName }) => {
    const existing = await ctx.db
      .query("projects")
      .withIndex("by_org_repo", (q) => q.eq("org", org).eq("repo", repo))
      .first();
    if (existing) {
      throw new Error(`Project ${org}/${repo} is already registered`);
    }
    const now = Date.now();
    return await ctx.db.insert("projects", {
      org,
      repo,
      displayName,
      hasDokploy: false,
      createdAt: now,
      updatedAt: now,
    });
  },
});

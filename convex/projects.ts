import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { orgValidator } from "./orgs";

/**
 * Shape of a `projects` document as returned from queries.
 * Must stay in sync with the `projects` table in `convex/schema.ts`.
 */
export const projectValidator = v.object({
  _id: v.id("projects"),
  _creationTime: v.number(),
  org: orgValidator,
  repo: v.string(),
  displayName: v.string(),
  hasDokploy: v.boolean(),
  devAppUrl: v.optional(v.string()),
  labelIds: v.optional(v.record(v.string(), v.number())),
  rebuildable: v.optional(v.boolean()),
  createdAt: v.number(),
  updatedAt: v.number(),
});

/**
 * Look up a single project by its org/repo pair.
 * Returns `null` when no project is registered for that pair.
 */
export const getByOrgRepo = query({
  args: { org: orgValidator, repo: v.string() },
  returns: v.union(projectValidator, v.null()),
  handler: async (ctx, { org, repo }) => {
    return await ctx.db
      .query("projects")
      .withIndex("by_org_repo", (q) => q.eq("org", org).eq("repo", repo))
      .first();
  },
});

/**
 * List all projects across all orgs, sorted by displayName.
 * Used by the chat creation dialog to select a project.
 */
export const list = query({
  args: {},
  returns: v.array(projectValidator),
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Unauthorized");
    
    const projects = await ctx.db.query("projects").collect();
    return projects.sort((a, b) => a.displayName.localeCompare(b.displayName));
  },
});

/**
 * List all projects registered under a Forgejo org, sorted by displayName.
 * Used by the Organizations sidebar and org page to render known repos.
 */
export const listByOrg = query({
  args: { org: orgValidator },
  returns: v.array(projectValidator),
  handler: async (ctx, { org }) => {
    const projects = await ctx.db
      .query("projects")
      .withIndex("by_org_repo", (q) => q.eq("org", org))
      .collect();
    return projects.sort((a, b) => a.displayName.localeCompare(b.displayName));
  },
});

/**
 * Register a new project (org/repo pair) with a display name.
 * Throws if a project with the same org/repo is already registered.
 */
export const create = mutation({
  args: {
    org: orgValidator,
    repo: v.string(),
    displayName: v.string(),
  },
  returns: v.id("projects"),
  handler: async (ctx, { org, repo, displayName }) => {
    const existing = await ctx.db
      .query("projects")
      .withIndex("by_org_repo", (q) => q.eq("org", org).eq("repo", repo))
      .first();
    if (existing) {
      throw new ConvexError({ code: "ALREADY_EXISTS", entity: "project" });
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

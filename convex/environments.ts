import { v } from "convex/values";
import { query, mutation } from "./_generated/server";

export const environmentValidator = v.object({
  _id: v.id("environments"),
  _creationTime: v.number(),
  projectId: v.id("projects"),
  name: v.string(),
  kind: v.union(
    v.literal("production"),
    v.literal("dev"),
    v.literal("local"),
  ),
  isPrBranchTarget: v.boolean(),
  dokployProjectId: v.optional(v.string()),
  dokployEnvironmentId: v.optional(v.string()),
  dokployNextjsServiceId: v.optional(v.string()),
  dokployConvexServiceId: v.optional(v.string()),
  dokployPostgresServiceId: v.optional(v.string()),
  appUrl: v.optional(v.string()),
  convexUrl: v.optional(v.string()),
  currentBranch: v.optional(v.string()),
  lastDeployedAt: v.optional(v.number()),
  lastDeployStatus: v.optional(v.string()),
  createdAt: v.number(),
  updatedAt: v.number(),
});

/**
 * Fetch an environment row by id.
 * Used by presas to look up Dokploy resource IDs before deploying.
 * Returns null if the row does not exist.
 */
export const getById = query({
  args: { id: v.id("environments") },
  returns: v.union(environmentValidator, v.null()),
  handler: async (ctx, { id }) => {
    return await ctx.db.get(id);
  },
});

/**
 * Record the outcome of a deploy on an environment.
 * Called by presas after the Dokploy redeploy call returns (success or failure).
 *
 * `branch` is the branch that was deployed (stored as `currentBranch`).
 * `status` is a short descriptor, e.g. "succeeded", "failed: <reason>".
 */
export const recordDeploy = mutation({
  args: {
    id: v.id("environments"),
    branch: v.string(),
    status: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, { id, branch, status }) => {
    await ctx.db.patch(id, {
      currentBranch: branch,
      lastDeployedAt: Date.now(),
      lastDeployStatus: status,
      updatedAt: Date.now(),
    });
    return null;
  },
});

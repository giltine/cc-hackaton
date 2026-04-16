import { v } from "convex/values";
import { query, mutation } from "./_generated/server";

/**
 * Fetch an environment row by id.
 * Used by presas to look up Dokploy resource IDs before deploying.
 * Returns null if the row does not exist.
 */
export const getById = query({
  args: { id: v.id("environments") },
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
  handler: async (ctx, { id, branch, status }) => {
    const row = await ctx.db.get(id);
    if (!row) {
      throw new Error(`environment ${id} not found`);
    }
    await ctx.db.patch(id, {
      currentBranch: branch,
      lastDeployedAt: Date.now(),
      lastDeployStatus: status,
      updatedAt: Date.now(),
    });
  },
});

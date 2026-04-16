import { v } from "convex/values";
import { query, mutation } from "./_generated/server";

const batchRunValidator = v.object({
  _id: v.id("batchRuns"),
  _creationTime: v.number(),
  projectId: v.id("projects"),
  kind: v.union(
    v.literal("run"),
    v.literal("fix"),
    v.literal("resume"),
    v.literal("review"),
    v.literal("triage"),
    v.literal("unpack"),
    v.literal("deploy"),
    v.literal("rebuild"),
    v.literal("discard"),
  ),
  params: v.object({
    issues: v.optional(v.array(v.number())),
    prNumber: v.optional(v.number()),
    branch: v.optional(v.string()),
    tool: v.optional(v.string()),
    skipIssues: v.optional(v.array(v.number())),
    environmentId: v.optional(v.id("environments")),
  }),
  state: v.union(
    v.literal("pending"),
    v.literal("claimed"),
    v.literal("running"),
    v.literal("completed"),
    v.literal("failed"),
    v.literal("halted"),
  ),
  requestedBy: v.id("users"),
  requestedFrom: v.union(v.literal("cc"), v.literal("telegram")),
  executorId: v.optional(v.string()),
  createdAt: v.number(),
  claimedAt: v.optional(v.number()),
  startedAt: v.optional(v.number()),
  completedAt: v.optional(v.number()),
  vairasExitCode: v.optional(v.number()),
  branchName: v.optional(v.string()),
  prNumber: v.optional(v.number()),
  errorMessage: v.optional(v.string()),
});

/**
 * List pending batchRuns, oldest first.
 * Used by the stampas executor to poll for work.
 */
export const listPending = query({
  args: { limit: v.number() },
  returns: v.array(batchRunValidator),
  handler: async (ctx, { limit }) => {
    return await ctx.db
      .query("batchRuns")
      .withIndex("by_state_created", (q) => q.eq("state", "pending"))
      .order("asc")
      .take(limit);
  },
});

/**
 * Atomically claim a pending batchRun for an executor.
 * Returns the updated row on success, or null if another executor
 * already claimed it or the row is not in pending state.
 */
export const claim = mutation({
  args: {
    id: v.id("batchRuns"),
    executorId: v.string(),
  },
  returns: v.union(batchRunValidator, v.null()),
  handler: async (ctx, { id, executorId }) => {
    const row = await ctx.db.get(id);
    if (!row || row.state !== "pending") {
      return null;
    }
    await ctx.db.patch(id, {
      state: "claimed",
      executorId,
      claimedAt: Date.now(),
    });
    return await ctx.db.get(id);
  },
});

/**
 * Transition a claimed run to running state.
 * Called by the executor immediately before it begins work.
 */
export const markRunning = mutation({
  args: { id: v.id("batchRuns") },
  returns: v.null(),
  handler: async (ctx, { id }) => {
    const row = await ctx.db.get(id);
    if (!row) {
      throw new Error(`batchRun ${id} not found`);
    }
    if (row.state !== "claimed") {
      throw new Error(
        `batchRun ${id} is in state ${row.state}, expected claimed`,
      );
    }
    await ctx.db.patch(id, {
      state: "running",
      startedAt: Date.now(),
    });
    return null;
  },
});

/**
 * Record terminal state for a batchRun.
 * Called by the executor after the work finishes (success or failure).
 */
export const complete = mutation({
  args: {
    id: v.id("batchRuns"),
    state: v.union(
      v.literal("completed"),
      v.literal("failed"),
      v.literal("halted"),
    ),
    vairasExitCode: v.optional(v.number()),
    branchName: v.optional(v.string()),
    prNumber: v.optional(v.number()),
    errorMessage: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { id, ...rest } = args;
    const row = await ctx.db.get(id);
    if (!row) {
      throw new Error(`batchRun ${id} not found`);
    }
    await ctx.db.patch(id, {
      ...rest,
      completedAt: Date.now(),
    });
    return null;
  },
});

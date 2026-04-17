import { v } from "convex/values";
import { query, mutation } from "./_generated/server";

const kindValidator = v.union(
  v.literal("run"),
  v.literal("fix"),
  v.literal("resume"),
  v.literal("review"),
  v.literal("triage"),
  v.literal("unpack"),
  v.literal("deploy"),
  v.literal("rebuild"),
  v.literal("discard"),
);

const paramsValidator = v.object({
  issues: v.optional(v.array(v.number())),
  prNumber: v.optional(v.number()),
  branch: v.optional(v.string()),
  tool: v.optional(v.string()),
  skipIssues: v.optional(v.array(v.number())),
  environmentId: v.optional(v.id("environments")),
});

const requestedFromValidator = v.union(v.literal("cc"), v.literal("telegram"));

const batchRunValidator = v.object({
  _id: v.id("batchRuns"),
  _creationTime: v.number(),
  projectId: v.id("projects"),
  kind: kindValidator,
  params: paramsValidator,
  state: v.union(
    v.literal("pending"),
    v.literal("claimed"),
    v.literal("running"),
    v.literal("completed"),
    v.literal("failed"),
    v.literal("halted"),
  ),
  requestedBy: v.id("users"),
  requestedFrom: requestedFromValidator,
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

/**
 * Insert a new pending batchRun.
 * Called by stampas Telegram handlers to enqueue work.
 */
export const enqueue = mutation({
  args: {
    projectId: v.id("projects"),
    kind: kindValidator,
    params: paramsValidator,
    requestedBy: v.id("users"),
    requestedFrom: requestedFromValidator,
  },
  returns: v.id("batchRuns"),
  handler: async (ctx, args) => {
    return await ctx.db.insert("batchRuns", {
      ...args,
      state: "pending",
      createdAt: Date.now(),
    });
  },
});

/**
 * Find batchRuns that this executor claimed or started running but
 * never completed. Called on executor startup to discover crash debris.
 */
export const listStuckForExecutor = query({
  args: { executorId: v.string() },
  returns: v.array(batchRunValidator),
  handler: async (ctx, { executorId }) => {
    const [claimed, running] = await Promise.all([
      ctx.db
        .query("batchRuns")
        .withIndex("by_executor_state", (q) =>
          q.eq("executorId", executorId).eq("state", "claimed"),
        )
        .collect(),
      ctx.db
        .query("batchRuns")
        .withIndex("by_executor_state", (q) =>
          q.eq("executorId", executorId).eq("state", "running"),
        )
        .collect(),
    ]);
    return [...claimed, ...running];
  },
});

/**
 * Halt any claimed or running batchRuns for a given project.
 * Called by the stampas /discard handler. Returns the count halted
 * so the handler can report it back to Telegram.
 */
export const halt = mutation({
  args: {
    projectId: v.id("projects"),
    reason: v.string(),
  },
  returns: v.number(),
  handler: async (ctx, { projectId, reason }) => {
    const stuck = await ctx.db
      .query("batchRuns")
      .withIndex("by_project", (q) => q.eq("projectId", projectId))
      .filter((q) =>
        q.or(
          q.eq(q.field("state"), "claimed"),
          q.eq(q.field("state"), "running"),
        ),
      )
      .collect();
    const now = Date.now();
    for (const row of stuck) {
      await ctx.db.patch(row._id, {
        state: "halted",
        errorMessage: reason,
        completedAt: now,
      });
    }
    return stuck.length;
  },
});

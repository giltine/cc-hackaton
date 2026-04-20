import { ConvexError, v } from "convex/values";
import { query } from "./_generated/server";
import { authComponent } from "./auth";

/**
 * Read path for `runLogs` consumed by the CC frontend (BatchRunLogDialog on
 * ProjectCard). The write path lives in stampas's authenticated HTTP route.
 *
 * Ordered by `seq`, not `_creationTime`: chunks can arrive out of order from
 * stdout/stderr racing in the subprocess, so `seq` is the source of truth for
 * log order.
 *
 * No pagination in v1 — per-batch log volume is bounded. If it grows into a
 * problem we can paginate later.
 */
export const listByBatch = query({
  args: { batchRunId: v.id("batchRuns") },
  returns: v.array(
    v.object({
      _id: v.id("runLogs"),
      chunk: v.string(),
      seq: v.number(),
      createdAt: v.number(),
    }),
  ),
  handler: async (ctx, { batchRunId }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) {
      throw new ConvexError({ code: "UNAUTHENTICATED" });
    }

    const rows = await ctx.db
      .query("runLogs")
      .withIndex("by_batch_seq", (q) => q.eq("batchRunId", batchRunId))
      .collect();

    return rows.map((r) => ({
      _id: r._id,
      chunk: r.chunk,
      seq: r.seq,
      createdAt: r.createdAt,
    }));
  },
});

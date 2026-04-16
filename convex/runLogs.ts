import { v } from "convex/values";
import { mutation } from "./_generated/server";

/**
 * Append a log chunk to a batchRun's log stream.
 * Called by the stampas executor's log streamer — one call per flush
 * (batched by time or size on the stampas side, not per-line).
 *
 * `seq` is a monotonically increasing sequence number per batchRun,
 * assigned by the streamer. It lets consumers reconstruct ordering
 * even if Convex insert timestamps collide at sub-millisecond
 * resolution.
 */
export const append = mutation({
  args: {
    batchRunId: v.id("batchRuns"),
    chunk: v.string(),
    seq: v.number(),
  },
  returns: v.null(),
  handler: async (ctx, { batchRunId, chunk, seq }) => {
    await ctx.db.insert("runLogs", {
      batchRunId,
      chunk,
      seq,
      createdAt: Date.now(),
    });
  },
});

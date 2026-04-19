import { v } from "convex/values";
import { query, mutation } from "./_generated/server";

const channelValidator = v.union(
  v.literal("cc"),
  v.literal("telegram"),
  v.literal("ntfy"),
);

// Active delivery channels — the drain in markDelivered fires once every
// active channel has acked. Expand this list as new consumers come online:
//   - "cc":      Phase 1 CC frontend notifications (not yet implemented)
//   - "ntfy":    tracked in giltine/vairas#9 (not yet deployed)
// Keeping this list accurate to what's actually consuming is load-bearing:
// listing a channel that never acks means readAt is never set, the row
// never drops out of by_unread, and the notification queue fails to drain.
const ALL_CHANNELS = ["telegram"] as const;

const notificationValidator = v.object({
  _id: v.id("notifications"),
  _creationTime: v.number(),
  kind: v.union(
    v.literal("batch_complete"),
    v.literal("batch_failed"),
    v.literal("review_ready"),
    v.literal("triage_ready"),
    v.literal("needs_attention"),
    v.literal("crash_recovery"),
  ),
  batchRunId: v.optional(v.id("batchRuns")),
  title: v.string(),
  body: v.string(),
  actions: v.optional(
    v.array(
      v.object({
        label: v.string(),
        kind: v.string(),
        params: v.any(),
      }),
    ),
  ),
  deliveredTo: v.array(channelValidator),
  readAt: v.optional(v.number()),
  createdAt: v.number(),
});

/**
 * List unread notifications that have not yet been delivered to `channel`,
 * ordered oldest-first. Called by delivery loops (e.g. stampas Telegram).
 */
export const listUndelivered = query({
  args: { channel: channelValidator },
  returns: v.array(notificationValidator),
  handler: async (ctx, { channel }) => {
    const unread = await ctx.db
      .query("notifications")
      .withIndex("by_unread", (q) => q.eq("readAt", undefined))
      .order("asc")
      .collect();
    return unread.filter((n) => !n.deliveredTo.includes(channel));
  },
});

/**
 * Mark a notification as delivered to `channel`. Idempotent — safe to
 * retry if a delivery ack races. Once `deliveredTo` covers every channel
 * in `ALL_CHANNELS`, automatically sets `readAt` so the row drops out of
 * `by_unread` and the queue drains.
 */
export const markDelivered = mutation({
  args: {
    id: v.id("notifications"),
    channel: channelValidator,
  },
  returns: v.null(),
  handler: async (ctx, { id, channel }) => {
    const row = await ctx.db.get(id);
    if (!row) {
      throw new Error(`notification ${id} not found`);
    }
    if (row.deliveredTo.includes(channel)) {
      return null;
    }
    const deliveredTo = [...row.deliveredTo, channel];
    await ctx.db.patch(id, {
      deliveredTo,
      ...(deliveredTo.length === ALL_CHANNELS.length
        ? { readAt: Date.now() }
        : {}),
    });
    return null;
  },
});

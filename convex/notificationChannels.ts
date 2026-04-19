import { v } from "convex/values";

/**
 * Source-of-truth tuple for every notification delivery channel known to
 * the system. The `channelValidator` and the schema's `deliveredTo` array
 * are derived from this tuple, so adding a new channel here propagates
 * automatically. `ALL_CHANNELS` (defined below) is a separate, narrower
 * tuple of channels that are *actively* consuming — see its comment for
 * why the two lists are kept distinct.
 */
export const CHANNELS = ["cc", "telegram", "ntfy"] as const;
export type Channel = (typeof CHANNELS)[number];

export const channelValidator = v.union(
  ...CHANNELS.map((c) => v.literal(c)),
);

/**
 * Active delivery channels — the drain in `markDelivered` fires once
 * every active channel has acked. Expand this list as new consumers come
 * online:
 *   - "cc":      Phase 1 CC frontend notifications (not yet implemented)
 *   - "ntfy":    tracked in giltine/vairas#9 (not yet deployed)
 * Keeping this list accurate to what's actually consuming is load-bearing:
 * listing a channel that never acks means `readAt` is never set, the row
 * never drops out of `by_unread`, and the notification queue fails to
 * drain.
 */
export const ALL_CHANNELS = ["telegram"] as const satisfies readonly Channel[];

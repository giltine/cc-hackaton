import { query, mutation } from "./_generated/server";
import { v } from "convex/values";

export const get = query({
  args: {
    userId: v.string(),
    serviceKey: v.string(),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("notificationReadState")
      .withIndex("by_user_service", (q) =>
        q.eq("userId", args.userId).eq("serviceKey", args.serviceKey)
      )
      .unique();
  },
});

export const markViewed = mutation({
  args: {
    userId: v.string(),
    serviceKey: v.string(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("notificationReadState")
      .withIndex("by_user_service", (q) =>
        q.eq("userId", args.userId).eq("serviceKey", args.serviceKey)
      )
      .unique();

    const now = Date.now();

    if (existing) {
      await ctx.db.patch(existing._id, { lastViewedAt: now });
    } else {
      await ctx.db.insert("notificationReadState", {
        userId: args.userId,
        serviceKey: args.serviceKey,
        lastViewedAt: now,
      });
    }
  },
});

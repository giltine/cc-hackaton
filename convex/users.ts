import { v } from "convex/values";
import { mutation } from "./_generated/server";

export const ensureByTelegramChatId = mutation({
  args: {
    telegramChatId: v.number(),
    displayName: v.string(),
  },
  returns: v.id("users"),
  handler: async (ctx, { telegramChatId, displayName }) => {
    const existing = await ctx.db
      .query("users")
      .withIndex("by_telegram", (q) => q.eq("telegramChatId", telegramChatId))
      .first();
    if (existing) return existing._id;
    return await ctx.db.insert("users", {
      telegramChatId,
      displayName,
      createdAt: Date.now(),
    });
  },
});

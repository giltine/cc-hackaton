import { query, mutation } from "./_generated/server";
import { v } from "convex/values";

export const byModule = query({
  args: { moduleId: v.id("modules") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("serviceTiles")
      .withIndex("by_module", (q) => q.eq("moduleId", args.moduleId))
      .collect();
  },
});

export const updatePosition = mutation({
  args: {
    id: v.id("serviceTiles"),
    gridX: v.number(),
    gridY: v.number(),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, {
      gridX: args.gridX,
      gridY: args.gridY,
      updatedAt: Date.now(),
    });
  },
});

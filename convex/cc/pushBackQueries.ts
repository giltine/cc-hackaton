import { internalQuery } from "../_generated/server";
import { v } from "convex/values";

export const getIssueForPushBack = internalQuery({
  args: { id: v.id("issues") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.id);
  },
});

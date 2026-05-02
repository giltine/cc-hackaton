import { internalQuery, query } from "../_generated/server";
import { v } from "convex/values";

export const getChatType = internalQuery({
  args: { id: v.id("chatTypes") },
  handler: async (ctx, { id }) => {
    return await ctx.db.get(id);
  },
});

export const listChatTypes = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db.query("chatTypes").collect();
  },
});

export const listInjectedDocs = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db.query("injectedDocs").collect();
  },
});

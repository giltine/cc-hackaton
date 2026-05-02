import { internalQuery, query } from "../_generated/server";
import { v } from "convex/values";

export const byId = query({
  args: { id: v.id("chats") },
  handler: async (ctx, { id }) => {
    const chat = await ctx.db.get(id);
    if (!chat) return null;
    const chatType = await ctx.db.get(chat.typeId);
    const project = chat.projectId ? await ctx.db.get(chat.projectId) : null;
    return { ...chat, chatType, project };
  },
});

export const list = query({
  args: {
    limit: v.optional(v.number()),
    cursor: v.optional(v.string()),
  },
  handler: async (ctx, { limit = 50, cursor }) => {
    // Implement cursor-based pagination
    const chats = await ctx.db
      .query("chats")
      .withIndex("by_state_lastMessage", (q) => q.eq("state", "active"))
      .order("desc")
      .paginate({ numItems: limit, cursor: cursor ?? null });
    
    return {
      page: await Promise.all(chats.page.map(async (chat) => ({
        ...chat,
        chatType: await ctx.db.get(chat.typeId),
        project: chat.projectId ? await ctx.db.get(chat.projectId) : null,
      }))),
      continueCursor: chats.continueCursor,
      isDone: chats.isDone,
    };
  },
});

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

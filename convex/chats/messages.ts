import { mutation, query } from "../_generated/server";
import { internal } from "../_generated/api";
import { v } from "convex/values";

export const send = mutation({
  args: {
    chatId: v.id("chats"),
    text: v.string(),
  },
  handler: async (ctx, { chatId, text }) => {
    const chat = await ctx.db.get(chatId);
    if (!chat) throw new Error("chat not found");
    if (text.trim().length === 0) throw new Error("empty message");

    // 1. Insert user message
    const messageId = await ctx.db.insert("messages", {
      chatId,
      role: "user",
      content: [{ type: "text", text }],
      status: "ok",
      createdAt: Date.now(),
    });

    // 2. Bump chat counters and auto-rename if this is the first user message
    const newCount = chat.messageCount + 1;
    const patch: any = {
      lastMessageAt: Date.now(),
      lastMessagePreview: text.slice(0, 200),
      messageCount: newCount,
    };
    if (chat.title === "New chat" && newCount === 1) {
      patch.title = text.slice(0, 80);
    }
    await ctx.db.patch(chatId, patch);

    // 3. Resolve project for the batchRun
    let projectId = chat.projectId;
    if (!projectId) {
      const fallback = await ctx.db
        .query("projects")
        .withIndex("by_org_repo", (q) =>
          q.eq("org", "giltine").eq("repo", "cc-hackaton"),
        )
        .first();
      if (!fallback) {
        throw new Error(
          "No projectId on chat and giltine/cc-hackaton not registered in projects table",
        );
      }
      projectId = fallback._id;
    }

    // 4. Enqueue chat_message batchRun
    const batchRunId = await ctx.db.insert("batchRuns", {
      projectId,
      kind: "chat_message",
      params: { chatId, messageId },
      state: "pending",
      requestedBy: chat.createdBy ?? "system",
      requestedFrom: "chat",
      runner: chat.runner ?? "bob",
      spawnedFromChatId: chatId,
      createdAt: Date.now(),
    });

    // 5. Trigger the stampas webhook kick
    await ctx.scheduler.runAfter(0, internal.stampas.webhook.kick, {});

    return { messageId, batchRunId };
  },
});

export const byChat = query({
  args: { chatId: v.id("chats") },
  handler: async (ctx, { chatId }) => {
    return await ctx.db
      .query("messages")
      .withIndex("by_chat", (q) => q.eq("chatId", chatId))
      .order("asc")
      .collect();
  },
});

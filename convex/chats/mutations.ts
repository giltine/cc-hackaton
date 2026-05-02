import { internalMutation, mutation } from "../_generated/server";
import { v } from "convex/values";
import { internal } from "../_generated/api";
import { authComponent } from "../auth";
import { ConvexError } from "convex/values";

export const upsertDoc = internalMutation({
  args: {
    repoSlug: v.string(),
    path: v.string(),
    ref: v.string(),
    content: v.string(),
    contentHash: v.string(),
    byteSize: v.number(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("injectedDocs")
      .withIndex("by_path", (q) =>
        q.eq("repoSlug", args.repoSlug).eq("path", args.path).eq("ref", args.ref)
      )
      .first();

    if (existing) {
      await ctx.db.patch(existing._id, {
        content: args.content,
        contentHash: args.contentHash,
        byteSize: args.byteSize,
        fetchedAt: Date.now(),
        fetchError: undefined,
      });
    } else {
      await ctx.db.insert("injectedDocs", {
        repoSlug: args.repoSlug,
        path: args.path,
        ref: args.ref,
        content: args.content,
        contentHash: args.contentHash,
        byteSize: args.byteSize,
        fetchedAt: Date.now(),
      });
    }
  },
});

export const upsertError = internalMutation({
  args: {
    repoSlug: v.string(),
    path: v.string(),
    ref: v.string(),
    error: v.string(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("injectedDocs")
      .withIndex("by_path", (q) =>
        q.eq("repoSlug", args.repoSlug).eq("path", args.path).eq("ref", args.ref)
      )
      .first();

    if (existing) {
      await ctx.db.patch(existing._id, {
        fetchedAt: Date.now(),
        fetchError: args.error,
      });
    } else {
      await ctx.db.insert("injectedDocs", {
        repoSlug: args.repoSlug,
        path: args.path,
        ref: args.ref,
        content: "",
        contentHash: "",
        byteSize: 0,
        fetchedAt: Date.now(),
        fetchError: args.error,
      });
    }
  },
});

export const create = mutation({
  args: {
    typeSlug: v.union(v.literal("planning"), v.literal("general")),
    projectId: v.optional(v.id("projects")),
  },
  handler: async (ctx, { typeSlug, projectId }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) {
      throw new ConvexError({ code: "UNAUTHENTICATED" });
    }

    const chatType = await ctx.db
      .query("chatTypes")
      .withIndex("by_slug", (q) => q.eq("slug", typeSlug))
      .first();
    if (!chatType) throw new Error(`unknown chat type: ${typeSlug}`);

    const chatId = await ctx.db.insert("chats", {
      title: "New chat",
      typeId: chatType._id,
      projectId,
      tags: [],
      state: "active",
      runner: "bob",
      messageCount: 0,
      lastMessageAt: Date.now(),
      createdAt: Date.now(),
      createdBy: user._id as string,
    });

    // Fire-and-forget doc refresh
    await ctx.scheduler.runAfter(0, internal.chats.docs.refreshTypeDefaultDocs, {
      chatTypeId: chatType._id,
    });

    return chatId;
  },
});

import { mutation } from "../_generated/server";
import { internal } from "../_generated/api";
import { v } from "convex/values";
import { lexicalContentValidator } from "../schemas/common";
import { authComponent } from "../auth";

export const create = mutation({
  args: {
    projectId: v.id("projects"),
    moduleId: v.optional(v.id("modules")),
    boardId: v.optional(v.id("boards")),
    title: v.string(),
    content: v.optional(lexicalContentValidator),
    plainText: v.optional(v.string()),
    status: v.union(
      v.literal("todo"),
      v.literal("in_progress"),
      v.literal("needs_checking"),
      v.literal("done"),
    ),
    priority: v.union(
      v.literal("low"),
      v.literal("medium"),
      v.literal("high"),
      v.literal("critical"),
    ),
    boardColumn: v.optional(v.string()),
    assigneeId: v.optional(v.string()),
    reportedBy: v.optional(v.string()),
    estimatedHours: v.optional(v.number()),
    createdBy: v.string(),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    return await ctx.db.insert("issues", {
      ...args,
      source: "cc",
      loggedHours: 0,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const update = mutation({
  args: {
    id: v.id("issues"),
    title: v.optional(v.string()),
    content: v.optional(lexicalContentValidator),
    plainText: v.optional(v.string()),
    status: v.optional(
      v.union(
        v.literal("todo"),
        v.literal("in_progress"),
        v.literal("needs_checking"),
        v.literal("done"),
      ),
    ),
    priority: v.optional(
      v.union(
        v.literal("low"),
        v.literal("medium"),
        v.literal("high"),
        v.literal("critical"),
      ),
    ),
    boardColumn: v.optional(v.string()),
    assigneeId: v.optional(v.string()),
    estimatedHours: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { id, ...fields } = args;
    const updates: Record<string, unknown> = { updatedAt: Date.now() };
    for (const [key, value] of Object.entries(fields)) {
      if (value !== undefined) {
        updates[key] = value;
      }
    }
    await ctx.db.patch(id, updates);

    // Push status/priority changes back to source system
    if (args.status !== undefined || args.priority !== undefined) {
      const updatedIssue = await ctx.db.get(id);
      if (updatedIssue?.source === "external") {
        await ctx.scheduler.runAfter(
          0,
          internal.cc.pushBack.pushStatusToSource,
          { issueId: id },
        );
      }
    }
  },
});

export const updateStatus = mutation({
  args: {
    id: v.id("issues"),
    status: v.union(
      v.literal("todo"),
      v.literal("in_progress"),
      v.literal("needs_checking"),
      v.literal("done"),
    ),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, {
      status: args.status,
      updatedAt: Date.now(),
    });

    // Push status change back to source system
    const issue = await ctx.db.get(args.id);
    if (issue?.source === "external") {
      await ctx.scheduler.runAfter(
        0,
        internal.cc.pushBack.pushStatusToSource,
        { issueId: args.id },
      );
    }
  },
});

export const remove = mutation({
  args: { id: v.id("issues") },
  handler: async (ctx, args) => {
    await ctx.db.delete(args.id);
  },
});

export const logHours = mutation({
  args: {
    id: v.id("issues"),
    hours: v.number(),
  },
  handler: async (ctx, args) => {
    const issue = await ctx.db.get(args.id);
    if (!issue) throw new Error("Issue not found");
    await ctx.db.patch(args.id, {
      loggedHours: (issue.loggedHours ?? 0) + args.hours,
      updatedAt: Date.now(),
    });
  },
});

export const createComment = mutation({
  args: {
    issueId: v.id("issues"),
    comment: lexicalContentValidator,
  },
  handler: async (ctx, args) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) throw new Error("Not authenticated");

    const issue = await ctx.db.get(args.issueId);
    if (!issue) throw new Error("Issue not found");

    const now = Date.now();
    return await ctx.db.insert("issueComments", {
      issueId: args.issueId,
      content: args.comment,
      createdBy: user._id as string,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const addFile = mutation({
  args: {
    issueId: v.id("issues"),
    storageId: v.id("_storage"),
    name: v.string(),
    size: v.number(),
    mimeType: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) throw new Error("Not authenticated");

    const issue = await ctx.db.get(args.issueId);
    if (!issue) throw new Error("Issue not found");

    return await ctx.db.insert("issueFiles", {
      issueId: args.issueId,
      storageId: args.storageId,
      name: args.name,
      size: args.size,
      mimeType: args.mimeType,
      createdBy: user._id as string,
      createdAt: Date.now(),
    });
  },
});

export const removeFile = mutation({
  args: { id: v.id("issueFiles") },
  handler: async (ctx, { id }) => {
    const file = await ctx.db.get(id);
    if (!file) throw new Error("File not found");

    await ctx.storage.delete(file.storageId);
    await ctx.db.delete(id);

    return id;
  },
});

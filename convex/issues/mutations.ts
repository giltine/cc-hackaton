import { mutation } from "../_generated/server";
import { v } from "convex/values";
import { lexicalContentValidator } from "../schemas/common";

export const create = mutation({
  args: {
    projectId: v.id("projects"),
    moduleId: v.optional(v.id("modules")),
    boardId: v.optional(v.id("boards")),
    title: v.string(),
    content: v.optional(lexicalContentValidator),
    plainText: v.optional(v.string()),
    status: v.union(
      v.literal("open"),
      v.literal("in_progress"),
      v.literal("resolved"),
      v.literal("closed"),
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
  },
});

export const updateStatus = mutation({
  args: {
    id: v.id("issues"),
    status: v.union(
      v.literal("open"),
      v.literal("in_progress"),
      v.literal("resolved"),
      v.literal("closed"),
    ),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, {
      status: args.status,
      updatedAt: Date.now(),
    });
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

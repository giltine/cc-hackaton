import { mutation } from "../_generated/server";
import { v } from "convex/values";
import { lexicalContentValidator } from "../schemas/common";

export const create = mutation({
  args: {
    projectId: v.id("projects"),
    moduleId: v.optional(v.id("modules")),
    issueId: v.optional(v.id("issues")),
    title: v.optional(v.string()),
    content: lexicalContentValidator,
    plainText: v.optional(v.string()),
    visibility: v.union(v.literal("private"), v.literal("team")),
    linkedEntities: v.optional(v.array(v.string())),
    createdBy: v.string(),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    return await ctx.db.insert("notes", {
      ...args,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const update = mutation({
  args: {
    id: v.id("notes"),
    title: v.optional(v.string()),
    content: v.optional(lexicalContentValidator),
    plainText: v.optional(v.string()),
    visibility: v.optional(v.union(v.literal("private"), v.literal("team"))),
    linkedEntities: v.optional(v.array(v.string())),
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

export const remove = mutation({
  args: { id: v.id("notes") },
  handler: async (ctx, args) => {
    await ctx.db.delete(args.id);
  },
});

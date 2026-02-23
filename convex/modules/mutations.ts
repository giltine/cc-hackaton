import { mutation } from "../_generated/server";
import { v } from "convex/values";

export const create = mutation({
  args: {
    projectId: v.id("projects"),
    name: v.string(),
    slug: v.string(),
    description: v.optional(v.string()),
    order: v.number(),
    gridColumns: v.number(),
    gridRows: v.number(),
    status: v.union(
      v.literal("active"),
      v.literal("building"),
      v.literal("archived"),
    ),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    return await ctx.db.insert("modules", {
      ...args,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const update = mutation({
  args: {
    id: v.id("modules"),
    name: v.optional(v.string()),
    slug: v.optional(v.string()),
    description: v.optional(v.string()),
    order: v.optional(v.number()),
    gridColumns: v.optional(v.number()),
    gridRows: v.optional(v.number()),
    status: v.optional(
      v.union(
        v.literal("active"),
        v.literal("building"),
        v.literal("archived"),
      ),
    ),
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
  args: { id: v.id("modules") },
  handler: async (ctx, args) => {
    const tiles = await ctx.db
      .query("serviceTiles")
      .withIndex("by_module", (q) => q.eq("moduleId", args.id))
      .first();
    if (tiles) {
      throw new Error("Cannot delete module with existing service tiles");
    }
    await ctx.db.delete(args.id);
  },
});

export const updateOrder = mutation({
  args: {
    updates: v.array(
      v.object({
        id: v.id("modules"),
        order: v.number(),
      }),
    ),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    for (const { id, order } of args.updates) {
      await ctx.db.patch(id, { order, updatedAt: now });
    }
  },
});

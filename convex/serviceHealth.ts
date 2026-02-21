import { query, mutation, action } from "./_generated/server";
import { api } from "./_generated/api";
import { v } from "convex/values";

export const get = query({
  args: { serviceKey: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("serviceHealthCache")
      .withIndex("by_service_key", (q) => q.eq("serviceKey", args.serviceKey))
      .unique();
  },
});

export const byProject = query({
  args: { projectId: v.id("projects") },
  handler: async (ctx, args) => {
    const tiles = await ctx.db
      .query("serviceTiles")
      .withIndex("by_project", (q) => q.eq("projectId", args.projectId))
      .collect();

    const healthEntries = await Promise.all(
      tiles.map(async (tile) => {
        const health = await ctx.db
          .query("serviceHealthCache")
          .withIndex("by_service_key", (q) =>
            q.eq("serviceKey", tile.serviceKey)
          )
          .unique();
        return {
          serviceKey: tile.serviceKey,
          health: health ?? null,
        };
      })
    );

    return healthEntries;
  },
});

export const upsert = mutation({
  args: {
    serviceKey: v.string(),
    health: v.string(),
    data: v.string(),
    source: v.string(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("serviceHealthCache")
      .withIndex("by_service_key", (q) => q.eq("serviceKey", args.serviceKey))
      .unique();

    const now = Date.now();

    if (existing) {
      await ctx.db.patch(existing._id, {
        health: args.health,
        data: args.data,
        source: args.source,
        fetchedAt: now,
      });
    } else {
      await ctx.db.insert("serviceHealthCache", {
        serviceKey: args.serviceKey,
        health: args.health,
        data: args.data,
        source: args.source,
        fetchedAt: now,
      });
    }
  },
});

export const pullDaemonStatus = action({
  args: {},
  handler: async (ctx) => {
    const url = process.env.ARDI_CRM_STATUS_URL;
    const secret = process.env.CC_SECRET;

    if (!url || !secret) {
      console.warn("pullDaemonStatus: ARDI_CRM_STATUS_URL or CC_SECRET not set");
      return;
    }

    let response: Response;
    try {
      response = await fetch(url, {
        method: "GET",
        headers: { Authorization: `Bearer ${secret}` },
      });
    } catch (err) {
      console.warn("pullDaemonStatus: fetch failed", err);
      return;
    }

    if (!response.ok) {
      console.warn(`pullDaemonStatus: non-200 status ${response.status}`);
      return;
    }

    const data = await response.json();

    await ctx.runMutation(api.serviceHealth.upsert, {
      serviceKey: data.serviceKey,
      health: data.health,
      data: JSON.stringify(data),
      source: "pull",
    });
  },
});

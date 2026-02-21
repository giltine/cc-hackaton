import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  projects: defineTable({
    name: v.string(),
    slug: v.string(),
    description: v.optional(v.string()),
    order: v.number(),
    gridColumns: v.number(),
    gridRows: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_slug", ["slug"]),

  serviceTiles: defineTable({
    projectId: v.id("projects"),
    name: v.string(),
    serviceKey: v.string(),
    tileType: v.string(),
    gridX: v.number(),
    gridY: v.number(),
    width: v.number(),
    height: v.number(),
    config: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_project", ["projectId"])
    .index("by_service_key", ["serviceKey"]),

  serviceHealthCache: defineTable({
    serviceKey: v.string(),
    health: v.string(),
    data: v.string(),
    source: v.string(),
    fetchedAt: v.number(),
  }).index("by_service_key", ["serviceKey"]),

  notificationReadState: defineTable({
    userId: v.string(),
    serviceKey: v.string(),
    lastViewedAt: v.number(),
  }).index("by_user_service", ["userId", "serviceKey"]),
});

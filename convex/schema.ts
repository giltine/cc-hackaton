import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { lexicalContentValidator } from "./schemas/common";

export default defineSchema({
  // Umbrella level — e.g. "ARDI"
  projects: defineTable({
    name: v.string(),
    slug: v.string(),
    description: v.optional(v.string()),
    order: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_slug", ["slug"]),

  // Deployable units within a project — e.g. "ARDI CRM", "Backup Orchestrator"
  modules: defineTable({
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
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_slug", ["slug"])
    .index("by_project", ["projectId"]),

  serviceTiles: defineTable({
    moduleId: v.id("modules"),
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
    .index("by_module", ["moduleId"])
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

  // Issues — can belong to a project and optionally scoped to a module/board
  issues: defineTable({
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

    externalId: v.optional(v.string()),
    source: v.union(v.literal("cc"), v.literal("external")),
    sourceSystem: v.optional(v.string()),
    deletedAtSource: v.optional(v.boolean()),

    assigneeId: v.optional(v.string()),
    reportedBy: v.optional(v.string()),

    estimatedHours: v.optional(v.number()),
    loggedHours: v.optional(v.number()),

    createdBy: v.string(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_project", ["projectId"])
    .index("by_module", ["moduleId"])
    .index("by_board", ["boardId"])
    .index("by_status", ["status"])
    .index("by_external_id", ["externalId"]),

  issueComments: defineTable({
    issueId: v.id("issues"),
    content: lexicalContentValidator,
    plainText: v.optional(v.string()),
    createdBy: v.string(),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_issue", ["issueId"]),

  issueFiles: defineTable({
    issueId: v.id("issues"),
    storageId: v.id("_storage"),
    name: v.string(),
    size: v.number(),
    mimeType: v.string(),
    createdBy: v.string(),
    createdAt: v.number(),
  }).index("by_issue", ["issueId"]),

  boards: defineTable({
    projectId: v.id("projects"),
    moduleId: v.optional(v.id("modules")),
    name: v.string(),
    columns: v.string(),
    createdBy: v.string(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_project", ["projectId"])
    .index("by_module", ["moduleId"]),

  notes: defineTable({
    projectId: v.id("projects"),
    moduleId: v.optional(v.id("modules")),
    issueId: v.optional(v.id("issues")),

    title: v.optional(v.string()),
    content: lexicalContentValidator,
    plainText: v.optional(v.string()),

    visibility: v.union(v.literal("private"), v.literal("team")),

    linkedEntities: v.optional(v.array(v.string())),

    createdBy: v.string(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_project", ["projectId"])
    .index("by_module", ["moduleId"])
    .index("by_issue", ["issueId"])
    .index("by_created_by", ["createdBy"]),

  issueSyncState: defineTable({
    sourceSystem: v.string(),
    lastSyncedAt: v.number(),
    lastPushReceivedAt: v.optional(v.number()),
    syncStatus: v.union(
      v.literal("ok"),
      v.literal("syncing"),
      v.literal("error"),
    ),
    errorMessage: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_source", ["sourceSystem"]),
});

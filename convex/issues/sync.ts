import { internalMutation } from "../_generated/server";
import { v } from "convex/values";
import { lexicalContentValidator } from "../schemas/common";

export const receivePush = internalMutation({
  args: {
    sourceSystem: v.string(),
    issues: v.array(
      v.object({
        externalId: v.string(),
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
        reportedBy: v.optional(v.string()),
        createdBy: v.string(),
      }),
    ),
    projectId: v.id("projects"),
    moduleId: v.optional(v.id("modules")),
  },
  handler: async (ctx, args) => {
    const now = Date.now();

    for (const issue of args.issues) {
      const existing = await ctx.db
        .query("issues")
        .withIndex("by_external_id", (q) =>
          q.eq("externalId", issue.externalId),
        )
        .unique();

      if (existing) {
        await ctx.db.patch(existing._id, {
          title: issue.title,
          content: issue.content,
          plainText: issue.plainText,
          status: issue.status,
          priority: issue.priority,
          updatedAt: now,
        });
      } else {
        await ctx.db.insert("issues", {
          projectId: args.projectId,
          moduleId: args.moduleId,
          title: issue.title,
          content: issue.content,
          plainText: issue.plainText,
          status: issue.status,
          priority: issue.priority,
          reportedBy: issue.reportedBy,
          createdBy: issue.createdBy,
          externalId: issue.externalId,
          source: "external",
          sourceSystem: args.sourceSystem,
          createdAt: now,
          updatedAt: now,
        });
      }
    }

    // Update sync state
    const syncState = await ctx.db
      .query("issueSyncState")
      .withIndex("by_source", (q) => q.eq("sourceSystem", args.sourceSystem))
      .unique();

    if (syncState) {
      await ctx.db.patch(syncState._id, {
        lastPushReceivedAt: now,
        syncStatus: "ok",
        updatedAt: now,
      });
    } else {
      await ctx.db.insert("issueSyncState", {
        sourceSystem: args.sourceSystem,
        lastSyncedAt: 0,
        lastPushReceivedAt: now,
        syncStatus: "ok",
        createdAt: now,
        updatedAt: now,
      });
    }
  },
});

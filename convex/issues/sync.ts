import { internalMutation } from "../_generated/server";
import { v } from "convex/values";
import type { Id } from "../_generated/dataModel";
import { lexicalContentValidator } from "../schemas/common";

export const receivePush = internalMutation({
  args: {
    sourceSystem: v.string(),
    projectSlug: v.string(),
    moduleSlug: v.optional(v.string()),
    issues: v.array(
      v.object({
        externalId: v.string(),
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
        reportedBy: v.optional(v.string()),
        createdBy: v.string(),
      }),
    ),
    deletedExternalIds: v.optional(v.array(v.string())),
  },
  handler: async (ctx, args) => {
    const now = Date.now();

    // Resolve project slug to ID
    const project = await ctx.db
      .query("projects")
      .withIndex("by_slug", (q) => q.eq("slug", args.projectSlug))
      .unique();

    if (!project) {
      console.error(`receivePush: unknown project slug "${args.projectSlug}"`);
      return;
    }

    // Optionally resolve module slug to ID
    let moduleId: Id<"modules"> | undefined = undefined;
    if (args.moduleSlug) {
      const slug = args.moduleSlug;
      const module_ = await ctx.db
        .query("modules")
        .withIndex("by_slug", (q) => q.eq("slug", slug))
        .unique();
      if (module_) {
        moduleId = module_._id;
      }
    }

    // Upsert issues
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
          deletedAtSource: false,
          updatedAt: now,
        });
      } else {
        await ctx.db.insert("issues", {
          projectId: project._id,
          moduleId,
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
          deletedAtSource: false,
          createdAt: now,
          updatedAt: now,
        });
      }
    }

    // Handle soft-deletes
    if (args.deletedExternalIds && args.deletedExternalIds.length > 0) {
      for (const extId of args.deletedExternalIds) {
        const existing = await ctx.db
          .query("issues")
          .withIndex("by_external_id", (q) => q.eq("externalId", extId))
          .unique();

        if (existing) {
          await ctx.db.patch(existing._id, {
            status: "done",
            deletedAtSource: true,
            updatedAt: now,
          });
        }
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

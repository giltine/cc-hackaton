import { query } from "../_generated/server";
import { v } from "convex/values";
import { authComponent } from "../auth";

export const getByProject = query({
  args: {
    projectId: v.id("projects"),
    status: v.optional(
      v.union(
        v.literal("todo"),
        v.literal("in_progress"),
        v.literal("needs_checking"),
        v.literal("done"),
      ),
    ),
  },
  handler: async (ctx, args) => {
    let q = ctx.db
      .query("issues")
      .withIndex("by_project", (q) => q.eq("projectId", args.projectId));

    const issues = await q.collect();

    if (args.status) {
      return issues.filter((i) => i.status === args.status);
    }
    return issues;
  },
});

export const getByModule = query({
  args: { moduleId: v.id("modules") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("issues")
      .withIndex("by_module", (q) => q.eq("moduleId", args.moduleId))
      .collect();
  },
});

export const getByBoard = query({
  args: { boardId: v.id("boards") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("issues")
      .withIndex("by_board", (q) => q.eq("boardId", args.boardId))
      .collect();
  },
});

export const getById = query({
  args: { id: v.id("issues") },
  handler: async (ctx, args) => {
    const issue = await ctx.db.get(args.id);
    if (!issue) return null;

    const creator = await authComponent.getAnyUserById(ctx, issue.createdBy);

    return {
      ...issue,
      creatorName: creator?.name ?? "Unknown User",
    };
  },
});

export const list = query({
  args: {
    status: v.optional(
      v.union(
        v.literal("todo"),
        v.literal("in_progress"),
        v.literal("needs_checking"),
        v.literal("done"),
      ),
    ),
    sortBy: v.optional(v.union(v.literal("priority"), v.literal("recent"))),
  },
  handler: async (ctx, { status, sortBy = "recent" }) => {
    let issuesQuery;

    if (status) {
      issuesQuery = ctx.db
        .query("issues")
        .withIndex("by_status", (q) => q.eq("status", status));
    } else {
      issuesQuery = ctx.db.query("issues").order("desc");
    }

    let issues = await issuesQuery.collect();

    if (sortBy === "recent") {
      issues = issues.sort((a, b) => b._creationTime - a._creationTime);
    }

    return issues;
  },
});

export const listByProjectSlug = query({
  args: {
    projectSlug: v.string(),
    status: v.optional(
      v.union(
        v.literal("todo"),
        v.literal("in_progress"),
        v.literal("needs_checking"),
        v.literal("done"),
      ),
    ),
    sortBy: v.optional(v.union(v.literal("priority"), v.literal("recent"))),
  },
  handler: async (ctx, { projectSlug, status, sortBy = "recent" }) => {
    const project = await ctx.db
      .query("projects")
      .withIndex("by_slug", (q) => q.eq("slug", projectSlug))
      .unique();

    if (!project) return [];

    let issues = await ctx.db
      .query("issues")
      .withIndex("by_project", (q) => q.eq("projectId", project._id))
      .collect();

    if (status) {
      issues = issues.filter((i) => i.status === status);
    }

    if (sortBy === "recent") {
      issues = issues.sort((a, b) => b._creationTime - a._creationTime);
    }

    return issues;
  },
});

export const getCommentsByIssueId = query({
  args: { issueId: v.id("issues") },
  handler: async (ctx, { issueId }) => {
    const comments = await ctx.db
      .query("issueComments")
      .withIndex("by_issue", (q) => q.eq("issueId", issueId))
      .order("desc")
      .collect();

    const commentsWithUsers = await Promise.all(
      comments.map(async (comment) => {
        let authorName = "Unknown User";
        if (comment.createdBy) {
          const user = await authComponent.getAnyUserById(ctx, comment.createdBy);
          authorName = user?.name ?? "Unknown User";
        }
        return {
          ...comment,
          authorName,
        };
      }),
    );

    return commentsWithUsers;
  },
});

export const getFilesByIssueId = query({
  args: { issueId: v.id("issues") },
  handler: async (ctx, { issueId }) => {
    return await ctx.db
      .query("issueFiles")
      .withIndex("by_issue", (q) => q.eq("issueId", issueId))
      .collect();
  },
});

export const getFileUrls = query({
  args: { issueId: v.id("issues") },
  handler: async (ctx, { issueId }) => {
    const files = await ctx.db
      .query("issueFiles")
      .withIndex("by_issue", (q) => q.eq("issueId", issueId))
      .collect();

    const urlMap: Record<string, string | null> = {};

    for (const file of files) {
      const url = await ctx.storage.getUrl(file.storageId);
      urlMap[file._id] = url;
    }

    return urlMap;
  },
});

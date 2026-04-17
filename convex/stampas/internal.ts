/**
 * Internal-only query/mutation functions invoked from the
 * /api/stampas/* HTTP routes (see ./routes.ts).
 *
 * Bodies mirror the existing public `mutation()` / `query()` exports in
 * ../batchRuns.ts, ../runLogs.ts, ../projects.ts, and ../users.ts. Those
 * public exports intentionally stay live during Phase 1; they will be
 * deleted in Phase 3 after stampas has cut over to the HTTP routes. See
 * docs/stampas-http-api.md Section 5.
 */

import { v } from "convex/values";
import { internalMutation, internalQuery } from "../_generated/server";

// ---------- shared validators ----------

const kindValidator = v.union(
  v.literal("run"),
  v.literal("fix"),
  v.literal("resume"),
  v.literal("review"),
  v.literal("triage"),
  v.literal("unpack"),
  v.literal("deploy"),
  v.literal("rebuild"),
  v.literal("discard"),
);

const paramsValidator = v.object({
  issues: v.optional(v.array(v.number())),
  prNumber: v.optional(v.number()),
  branch: v.optional(v.string()),
  tool: v.optional(v.string()),
  skipIssues: v.optional(v.array(v.number())),
  environmentId: v.optional(v.id("environments")),
});

const requestedFromValidator = v.union(v.literal("cc"), v.literal("telegram"));

const batchRunValidator = v.object({
  _id: v.id("batchRuns"),
  _creationTime: v.number(),
  projectId: v.id("projects"),
  kind: kindValidator,
  params: paramsValidator,
  state: v.union(
    v.literal("pending"),
    v.literal("claimed"),
    v.literal("running"),
    v.literal("completed"),
    v.literal("failed"),
    v.literal("halted"),
  ),
  requestedBy: v.id("users"),
  requestedFrom: requestedFromValidator,
  executorId: v.optional(v.string()),
  createdAt: v.number(),
  claimedAt: v.optional(v.number()),
  startedAt: v.optional(v.number()),
  completedAt: v.optional(v.number()),
  vairasExitCode: v.optional(v.number()),
  branchName: v.optional(v.string()),
  prNumber: v.optional(v.number()),
  errorMessage: v.optional(v.string()),
});

// ---------- projects ----------

export const projectsGetById = internalQuery({
  args: { id: v.id("projects") },
  handler: async (ctx, { id }) => {
    return await ctx.db.get(id);
  },
});

export const projectsEnsureByOrgRepo = internalMutation({
  args: { org: v.string(), repo: v.string() },
  returns: v.id("projects"),
  handler: async (ctx, { org, repo }) => {
    const existing = await ctx.db
      .query("projects")
      .withIndex("by_org_repo", (q) => q.eq("org", org).eq("repo", repo))
      .first();
    if (existing) return existing._id;
    const now = Date.now();
    return await ctx.db.insert("projects", {
      org,
      repo,
      displayName: `${org}/${repo}`,
      hasDokploy: false,
      createdAt: now,
      updatedAt: now,
    });
  },
});

// ---------- users ----------

export const usersEnsureByTelegramChatId = internalMutation({
  args: {
    telegramChatId: v.number(),
    displayName: v.string(),
  },
  returns: v.id("users"),
  handler: async (ctx, { telegramChatId, displayName }) => {
    const existing = await ctx.db
      .query("users")
      .withIndex("by_telegram", (q) => q.eq("telegramChatId", telegramChatId))
      .first();
    if (existing) return existing._id;
    return await ctx.db.insert("users", {
      telegramChatId,
      displayName,
      createdAt: Date.now(),
    });
  },
});

// ---------- batchRuns ----------

export const batchRunsListPending = internalQuery({
  args: { limit: v.number() },
  returns: v.array(batchRunValidator),
  handler: async (ctx, { limit }) => {
    return await ctx.db
      .query("batchRuns")
      .withIndex("by_state_created", (q) => q.eq("state", "pending"))
      .order("asc")
      .take(limit);
  },
});

export const batchRunsListStuckForExecutor = internalQuery({
  args: { executorId: v.string() },
  returns: v.array(batchRunValidator),
  handler: async (ctx, { executorId }) => {
    const [claimed, running] = await Promise.all([
      ctx.db
        .query("batchRuns")
        .withIndex("by_executor_state", (q) =>
          q.eq("executorId", executorId).eq("state", "claimed"),
        )
        .collect(),
      ctx.db
        .query("batchRuns")
        .withIndex("by_executor_state", (q) =>
          q.eq("executorId", executorId).eq("state", "running"),
        )
        .collect(),
    ]);
    return [...claimed, ...running];
  },
});

export const batchRunsClaim = internalMutation({
  args: {
    id: v.id("batchRuns"),
    executorId: v.string(),
  },
  returns: v.union(batchRunValidator, v.null()),
  handler: async (ctx, { id, executorId }) => {
    const row = await ctx.db.get(id);
    if (!row || row.state !== "pending") {
      return null;
    }
    await ctx.db.patch(id, {
      state: "claimed",
      executorId,
      claimedAt: Date.now(),
    });
    return await ctx.db.get(id);
  },
});

export const batchRunsMarkRunning = internalMutation({
  args: { id: v.id("batchRuns") },
  returns: v.null(),
  handler: async (ctx, { id }) => {
    const row = await ctx.db.get(id);
    if (!row) {
      throw new Error(`batchRun ${id} not found`);
    }
    if (row.state !== "claimed") {
      throw new Error(
        `batchRun ${id} is in state ${row.state}, expected claimed`,
      );
    }
    await ctx.db.patch(id, {
      state: "running",
      startedAt: Date.now(),
    });
    return null;
  },
});

type CompleteArgs = {
  state: "completed" | "failed" | "halted";
  vairasExitCode?: number;
  branchName?: string;
  prNumber?: number;
  errorMessage?: string;
};

function composeNotificationTitle(
  slug: string,
  args: CompleteArgs,
): string {
  if (args.state === "completed") return `✅ Run completed: ${slug}`;
  if (args.state === "failed") return `❌ Run failed: ${slug}`;
  return `⚠️ Run halted: ${slug}`;
}

function composeNotificationBody(
  slug: string,
  row: { params: { issues?: number[] } },
  args: CompleteArgs,
): string {
  const lines: string[] = [];
  const issues = row.params.issues;
  if (issues && issues.length > 0) {
    lines.push(
      `Issues: ${issues.map((n) => `#${n}`).join(", ")}`,
    );
  }
  if (args.branchName) {
    lines.push(`Branch: ${args.branchName}`);
  }
  if (args.state === "completed") {
    if (args.prNumber !== undefined) {
      lines.push(`PR: ${slug}#${args.prNumber}`);
    }
    if (args.vairasExitCode !== undefined) {
      lines.push(`Exit code: ${args.vairasExitCode}`);
    }
  } else if (args.state === "failed") {
    if (args.errorMessage) {
      lines.push(`Error: ${args.errorMessage}`);
    }
  } else {
    if (args.errorMessage) {
      lines.push(`Reason: ${args.errorMessage}`);
    }
  }
  return lines.join("\n");
}

export const batchRunsComplete = internalMutation({
  args: {
    id: v.id("batchRuns"),
    state: v.union(
      v.literal("completed"),
      v.literal("failed"),
      v.literal("halted"),
    ),
    vairasExitCode: v.optional(v.number()),
    branchName: v.optional(v.string()),
    prNumber: v.optional(v.number()),
    errorMessage: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { id, ...rest } = args;
    const row = await ctx.db.get(id);
    if (!row) {
      throw new Error(`batchRun ${id} not found`);
    }
    if (
      row.state === "completed" ||
      row.state === "failed" ||
      row.state === "halted"
    ) {
      return null;
    }
    const now = Date.now();
    await ctx.db.patch(id, {
      ...rest,
      completedAt: now,
    });

    const project = await ctx.db.get(row.projectId);
    const slug = project ? `${project.org}/${project.repo}` : "unknown";
    const kind =
      args.state === "completed"
        ? "batch_complete"
        : args.state === "failed"
          ? "batch_failed"
          : "needs_attention";
    await ctx.db.insert("notifications", {
      kind,
      batchRunId: id,
      title: composeNotificationTitle(slug, rest),
      body: composeNotificationBody(slug, row, rest),
      deliveredTo: [],
      createdAt: now,
    });
    return null;
  },
});

export const batchRunsEnqueue = internalMutation({
  args: {
    projectId: v.id("projects"),
    kind: kindValidator,
    params: paramsValidator,
    requestedBy: v.id("users"),
    requestedFrom: requestedFromValidator,
  },
  returns: v.id("batchRuns"),
  handler: async (ctx, args) => {
    return await ctx.db.insert("batchRuns", {
      ...args,
      state: "pending",
      createdAt: Date.now(),
    });
  },
});

export const batchRunsHalt = internalMutation({
  args: {
    projectId: v.id("projects"),
    reason: v.string(),
  },
  returns: v.number(),
  handler: async (ctx, { projectId, reason }) => {
    const stuck = await ctx.db
      .query("batchRuns")
      .withIndex("by_project", (q) => q.eq("projectId", projectId))
      .filter((q) =>
        q.or(
          q.eq(q.field("state"), "claimed"),
          q.eq(q.field("state"), "running"),
        ),
      )
      .collect();
    const now = Date.now();
    for (const row of stuck) {
      await ctx.db.patch(row._id, {
        state: "halted",
        errorMessage: reason,
        completedAt: now,
      });
    }
    return stuck.length;
  },
});

// ---------- runLogs ----------

export const runLogsAppend = internalMutation({
  args: {
    batchRunId: v.id("batchRuns"),
    chunk: v.string(),
    seq: v.number(),
  },
  returns: v.null(),
  handler: async (ctx, { batchRunId, chunk, seq }) => {
    await ctx.db.insert("runLogs", {
      batchRunId,
      chunk,
      seq,
      createdAt: Date.now(),
    });
  },
});

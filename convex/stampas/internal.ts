/**
 * Internal-only query/mutation functions invoked from the
 * /api/stampas/* HTTP routes (see ./routes.ts). These are the only
 * path stampas uses to mutate batchRuns, runLogs, projects, and telegram
 * identities; the previously-public mirror exports were deleted in
 * Phase 3. See docs/stampas-http-api.md Section 5.
 */

import { v, type Infer } from "convex/values";
import {
  internalMutation,
  internalQuery,
  type MutationCtx,
} from "../_generated/server";
import { components, internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import { enqueueDeployForPrTarget } from "../autoDeploy";
import { environmentValidator } from "../environments";
import { ALL_CHANNELS, channelValidator } from "../notificationChannels";
import { orgValidator } from "../orgs";
import { projectValidator } from "../projects";
import { requestedFromValidator } from "../schemas/batchRuns";

// ---------- shared validators ----------

const kindValidator = v.union(
  v.literal("run"),
  v.literal("fix"),
  v.literal("review"),
  v.literal("triage"),
  v.literal("unpack"),
  v.literal("deploy"),
  v.literal("rebuild"),
  v.literal("provision"),
  v.literal("chat_message"),
);

type Kind = Infer<typeof kindValidator>;

const KIND_LABELS: Record<Kind, string> = {
  run: "Run",
  fix: "Fix",
  review: "Review",
  triage: "Triage",
  unpack: "Unpack",
  deploy: "Deploy",
  rebuild: "Rebuild",
  provision: "Provision",
  chat_message: "Chat Message",
};

const paramsValidator = v.object({
  issues: v.optional(v.array(v.number())),
  prNumber: v.optional(v.number()),
  branch: v.optional(v.string()),
  tool: v.optional(v.string()),
  skipIssues: v.optional(v.array(v.number())),
  environmentId: v.optional(v.id("environments")),
  resume: v.optional(v.boolean()),
  discard: v.optional(v.boolean()),
  chatId: v.optional(v.id("chats")),
  messageId: v.optional(v.id("messages")),
});

const batchRunValidator = v.object({
  _id: v.id("batchRuns"),
  _creationTime: v.number(),
  projectId: v.id("projects"),
  kind: kindValidator,
  params: paramsValidator,
  runner: v.optional(v.union(v.literal("claude"), v.literal("bob"))),
  spawnedFromChatId: v.optional(v.id("chats")),
  state: v.union(
    v.literal("pending"),
    v.literal("claimed"),
    v.literal("running"),
    v.literal("completed"),
    v.literal("failed"),
    v.literal("halted"),
  ),
  requestedBy: v.string(),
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

// ---------- environments ----------

export const environmentsGetById = internalQuery({
  args: { id: v.id("environments") },
  returns: v.union(environmentValidator, v.null()),
  handler: async (ctx, { id }) => {
    return await ctx.db.get(id);
  },
});

export const environmentsRecordDeploy = internalMutation({
  args: {
    id: v.id("environments"),
    branch: v.string(),
    status: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, { id, branch, status }) => {
    await ctx.db.patch(id, {
      currentBranch: branch,
      lastDeployedAt: Date.now(),
      lastDeployStatus: status,
      updatedAt: Date.now(),
    });
    return null;
  },
});

export const environmentsRecordProvision = internalMutation({
  args: {
    id: v.id("environments"),
    dokployProjectId: v.optional(v.string()),
    dokployEnvironmentId: v.optional(v.string()),
    dokployPostgresServiceId: v.optional(v.string()),
    dokployConvexServiceId: v.optional(v.string()),
    convexUrl: v.optional(v.string()),
    appUrl: v.optional(v.string()),
  },
  returns: v.null(),
  // An explicit `undefined` in `db.patch` *clears* the field, so we drop
  // undefined keys to avoid wiping previously-recorded Dokploy IDs when a
  // future non-HTTP caller passes them as `undefined` (JSON.stringify
  // already drops them, so HTTP callers are unaffected today).
  handler: async (ctx, { id, ...patch }) => {
    const definedPatch = Object.fromEntries(
      Object.entries(patch).filter(([, value]) => value !== undefined),
    );
    await ctx.db.patch(id, { ...definedPatch, updatedAt: Date.now() });
    return null;
  },
});

// ---------- projects ----------

export const projectsGetById = internalQuery({
  args: { id: v.id("projects") },
  returns: v.union(projectValidator, v.null()),
  handler: async (ctx, { id }) => {
    return await ctx.db.get(id);
  },
});

export const projectsEnsureByOrgRepo = internalMutation({
  args: { org: orgValidator, repo: v.string() },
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

// ---------- telegramIdentities ----------

/**
 * Resolve (or create) the better-auth user corresponding to a Telegram chat.
 *
 * Returns the better-auth `user._id` as a string. On first contact from a
 * chat, creates a minimal better-auth user row (via the component adapter)
 * and links it through `telegramIdentities`. The synthetic email keeps
 * better-auth's required-fields contract satisfied without colliding with
 * real Keycloak users; when the same person later signs in via Keycloak,
 * that flow creates a separate better-auth user — linking the two is
 * tracked separately (out of scope here).
 */
export const telegramIdentitiesEnsure = internalMutation({
  args: {
    telegramChatId: v.number(),
    displayName: v.string(),
  },
  returns: v.string(),
  handler: async (ctx, { telegramChatId, displayName }) => {
    const existing = await ctx.db
      .query("telegramIdentities")
      .withIndex("by_telegram", (q) => q.eq("telegramChatId", telegramChatId))
      .first();
    if (existing) return existing.userId;

    const now = Date.now();
    const created = (await ctx.runMutation(
      components.betterAuth.adapter.create,
      {
        input: {
          model: "user",
          data: {
            name: displayName,
            email: `telegram-${telegramChatId}@telegram.cc.giltine.internal`,
            emailVerified: false,
            createdAt: now,
            updatedAt: now,
          },
        },
      },
    )) as { _id: string };

    await ctx.db.insert("telegramIdentities", {
      userId: created._id,
      telegramChatId,
      createdAt: now,
    });
    return created._id;
  },
});

// ---------- batchRuns ----------

export const batchRunsListPending = internalQuery({
  args: {
    limit: v.number(),
    excludeKinds: v.optional(v.array(kindValidator)),
  },
  returns: v.array(batchRunValidator),
  handler: async (ctx, { limit, excludeKinds }) => {
    const q = ctx.db
      .query("batchRuns")
      .withIndex("by_state_created", (q) => q.eq("state", "pending"))
      .order("asc");
    if (!excludeKinds || excludeKinds.length === 0) {
      return await q.take(limit);
    }
    return await q
      .filter((qf) =>
        qf.and(...excludeKinds.map((k) => qf.neq(qf.field("kind"), k))),
      )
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
  kind: Kind,
  slug: string,
  args: CompleteArgs,
): string {
  const label = KIND_LABELS[kind];
  if (args.state === "completed") return `✅ ${label} completed: ${slug}`;
  if (args.state === "failed") return `❌ ${label} failed: ${slug}`;
  return `⚠️ ${label} halted: ${slug}`;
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

/**
 * Insert a notification for a terminal batchRun transition. Shared by both
 * `batchRunsComplete` (executor-driven) and `batchRunsHalt`
 * (/discard-driven) so every terminal transition produces exactly one
 * notification.
 */
async function insertTerminalNotification(
  ctx: MutationCtx,
  params: {
    batchRunId: Id<"batchRuns">;
    slug: string;
    row: { kind: Kind; params: { issues?: number[] } };
    args: CompleteArgs;
    now: number;
  },
): Promise<void> {
  const { batchRunId, slug, row, args, now } = params;
  const kind =
    args.state === "completed"
      ? "batch_complete"
      : args.state === "failed"
        ? "batch_failed"
        : "needs_attention";
  await ctx.db.insert("notifications", {
    kind,
    batchRunId,
    title: composeNotificationTitle(row.kind, slug, args),
    body: composeNotificationBody(slug, row, args),
    deliveredTo: [],
    createdAt: now,
  });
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
    await insertTerminalNotification(ctx, {
      batchRunId: id,
      slug,
      row,
      args: rest,
      now,
    });

    // Predicate for the auto-review branch below. Restricting to
    // `run`/`fix` is the loop guard — without it, every auto-review
    // completion would enqueue another review forever.
    const isSuccessfulRunOrFix =
      args.state === "completed" &&
      (row.kind === "run" || row.kind === "fix");

    // Auto-deploy on initial `run` success only: Dokploy's git
    // integration auto-deploys on every push to a branch once the app
    // is associated with that branch (which happens during the initial
    // `run`'s deploy). A `fix` push lands on the same PR branch, so
    // Dokploy redeploys automatically — a cc-enqueued deploy here is
    // redundant and currently fails because vairas reports a wrong
    // `branchName` on fix runs (see giltine/vairas#153).
    if (
      args.state === "completed" &&
      row.kind === "run" &&
      args.branchName !== undefined &&
      args.prNumber !== undefined
    ) {
      await enqueueDeployForPrTarget(ctx, {
        projectId: row.projectId,
        branch: args.branchName,
        prNumber: args.prNumber,
        slug,
      });
    }

    // Auto-review on `run`/`fix` success: independent of the deploy branch
    // above. Fires for every successful run/fix that produced a PR,
    // regardless of dev-env config.
    if (isSuccessfulRunOrFix && args.prNumber !== undefined) {
      await ctx.runMutation(internal.stampas.internal.batchRunsEnqueue, {
        projectId: row.projectId,
        kind: "review",
        params: { prNumber: args.prNumber },
        requestedBy: "system",
        requestedFrom: "cc-webhook",
      });
    }
    return null;
  },
});

export const batchRunsEnqueue = internalMutation({
  args: {
    projectId: v.id("projects"),
    kind: kindValidator,
    params: paramsValidator,
    requestedBy: v.string(),
    requestedFrom: requestedFromValidator,
  },
  returns: v.id("batchRuns"),
  handler: async (ctx, args) => {
    const id = await ctx.db.insert("batchRuns", {
      ...args,
      state: "pending",
      createdAt: Date.now(),
    });
    await ctx.scheduler.runAfter(0, internal.stampas.webhook.kick, {});
    return id;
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
    const project = await ctx.db.get(projectId);
    const slug = project ? `${project.org}/${project.repo}` : "unknown";
    for (const row of stuck) {
      await ctx.db.patch(row._id, {
        state: "halted",
        errorMessage: reason,
        completedAt: now,
      });
      await insertTerminalNotification(ctx, {
        batchRunId: row._id,
        slug,
        row,
        args: { state: "halted", errorMessage: reason },
        now,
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
    return null;
  },
});

// ---------- notifications ----------

const notificationValidator = v.object({
  _id: v.id("notifications"),
  _creationTime: v.number(),
  kind: v.union(
    v.literal("batch_complete"),
    v.literal("batch_failed"),
    v.literal("review_ready"),
    v.literal("triage_ready"),
    v.literal("needs_attention"),
    v.literal("crash_recovery"),
  ),
  batchRunId: v.optional(v.id("batchRuns")),
  title: v.string(),
  body: v.string(),
  actions: v.optional(
    v.array(
      v.object({
        label: v.string(),
        kind: v.string(),
        params: v.any(),
      }),
    ),
  ),
  deliveredTo: v.array(channelValidator),
  readAt: v.optional(v.number()),
  createdAt: v.number(),
});

export const notificationsListUndelivered = internalQuery({
  args: { channel: channelValidator, limit: v.number() },
  returns: v.array(notificationValidator),
  handler: async (ctx, { channel, limit }) => {
    const unread = await ctx.db
      .query("notifications")
      .withIndex("by_unread", (q) => q.eq("readAt", undefined))
      .order("asc")
      .take(limit);
    return unread.filter((n) => !n.deliveredTo.includes(channel));
  },
});

/**
 * Mark a notification as delivered to `channel`. Idempotent — safe to
 * retry if a delivery ack races. Once `deliveredTo` covers every channel
 * in `ALL_CHANNELS`, automatically sets `readAt` so the row drops out of
 * `by_unread` and the queue drains.
 */
export const notificationsMarkDelivered = internalMutation({
  args: {
    id: v.id("notifications"),
    channel: channelValidator,
  },
  returns: v.null(),
  handler: async (ctx, { id, channel }) => {
    const row = await ctx.db.get(id);
    if (!row) {
      throw new Error(`notification ${id} not found`);
    }
    if (row.deliveredTo.includes(channel)) {
      return null;
    }
    const deliveredTo = [...row.deliveredTo, channel];
    const fullyDelivered = ALL_CHANNELS.every((ch) =>
      deliveredTo.includes(ch),
    );
    await ctx.db.patch(id, {
      deliveredTo,
      ...(fullyDelivered ? { readAt: Date.now() } : {}),
    });
    return null;
  },
});

/**
 * One-shot migration: backfill `readAt` on rows that are already fully
 * delivered to every channel in `ALL_CHANNELS` but predate the drain
 * logic in `notificationsMarkDelivered`. Without this, those rows sit in
 * `by_unread` forever and saturate `notificationsListUndelivered`'s take
 * window, starving newer undelivered rows. Safe to re-run; also drains
 * rows that become newly fully-delivered if `ALL_CHANNELS` is expanded.
 */
export const notificationsBackfillReadAt = internalMutation({
  args: {},
  returns: v.object({
    scanned: v.number(),
    patched: v.number(),
  }),
  handler: async (ctx) => {
    const unread = await ctx.db
      .query("notifications")
      .withIndex("by_unread", (q) => q.eq("readAt", undefined))
      .collect();
    let patched = 0;
    for (const row of unread) {
      const fullyDelivered = ALL_CHANNELS.every((channel) =>
        row.deliveredTo.includes(channel),
      );
      if (!fullyDelivered) continue;
      await ctx.db.patch(row._id, { readAt: row.createdAt });
      patched++;
    }
    return { scanned: unread.length, patched };
  },
});



// ---------- chats ----------

/**
 * Fetch the assembled system prompt and latest user message for a chat.
 * Used by stampas when claiming a `kind: "chat_message"` batchRun.
 */
export const chatsGetDispatch = internalQuery({
  args: { chatId: v.id("chats") },
  handler: async (ctx, { chatId }): Promise<{
    chatId: Id<"chats">;
    runner?: "claude" | "bob";
    sessionId?: string;
    systemPrompt: string;
    userMessage: {
      id: Id<"messages">;
      text: string;
    };
    chatTypeSlug: string;
  }> => {
    const chat = await ctx.db.get(chatId);
    if (!chat) {
      throw new Error(`Chat ${chatId} not found`);
    }

    const chatType = await ctx.db.get(chat.typeId);
    if (!chatType) {
      throw new Error(`Chat type ${chat.typeId} not found`);
    }

    // Fetch latest user message
    const messages = await ctx.db
      .query("messages")
      .withIndex("by_chat", (q) => q.eq("chatId", chatId))
      .order("desc")
      .take(1);
    
    if (messages.length === 0) {
      throw new Error(`No messages found for chat ${chatId}`);
    }

    const latestMessage = messages[0];
    if (latestMessage.role !== "user") {
      throw new Error(`Latest message for chat ${chatId} is not a user message`);
    }

    // Extract text from content blocks
    const textBlock = latestMessage.content.find((block: any) => block.type === "text");
    if (!textBlock) {
      throw new Error(`User message ${latestMessage._id} has no text content`);
    }

    // Assemble system prompt
    const systemPrompt = await ctx.runQuery(
      internal.chats.systemPrompt.assemble,
      { chatId },
    );

    return {
      chatId,
      runner: chat.runner,
      sessionId: chat.sessionId,
      systemPrompt,
      userMessage: {
        id: latestMessage._id,
        text: textBlock.text,
      },
      chatTypeSlug: chatType.slug,
    };
  },
});

/**
 * Insert an assistant message and update chat counters.
 * Used by stampas to post the agent's response back to cc.
 */
export const chatsPostAssistantMessage = internalMutation({
  args: {
    chatId: v.id("chats"),
    content: v.array(v.any()),
    spawnedBatchRunId: v.optional(v.id("batchRuns")),
    status: v.union(
      v.literal("ok"),
      v.literal("running"),
      v.literal("error"),
      v.literal("cancelled"),
    ),
    errorMessage: v.optional(v.string()),
    sessionId: v.optional(v.string()),
  },
  returns: v.id("messages"),
  handler: async (ctx, args) => {
    const { chatId, content, spawnedBatchRunId, status, errorMessage, sessionId } = args;
    
    const chat = await ctx.db.get(chatId);
    if (!chat) {
      throw new Error(`Chat ${chatId} not found`);
    }

    // Insert assistant message
    const messageId = await ctx.db.insert("messages", {
      chatId,
      role: "assistant",
      content,
      spawnedBatchRunId,
      status,
      errorMessage,
      createdAt: Date.now(),
    });

    // Extract preview text from first text block
    let preview = "";
    const textBlock = content.find((block: any) => block.type === "text");
    if (textBlock && textBlock.text) {
      preview = textBlock.text.slice(0, 200);
    }

    // Update chat counters and sessionId
    const patch: any = {
      lastMessageAt: Date.now(),
      messageCount: chat.messageCount + 1,
    };
    if (preview) {
      patch.lastMessagePreview = preview;
    }
    if (sessionId && !chat.sessionId) {
      patch.sessionId = sessionId;
    }
    await ctx.db.patch(chatId, patch);

    return messageId;
  },
});

// ---------- batchProposals ----------

export const batchProposalsCreate = internalMutation({
  args: {
    chatId: v.id("chats"),
    messageId: v.id("messages"),
    kind: v.union(v.literal("run"), v.literal("fix"), v.literal("review")),
    org: v.string(),
    repo: v.string(),
    issues: v.optional(v.array(v.number())),
    prNumber: v.optional(v.number()),
    runner: v.union(v.literal("claude"), v.literal("bob")),
    title: v.optional(v.string()),
    rationale: v.optional(v.string()),
  },
  returns: v.id("batchProposals"),
  handler: async (ctx, args) => {
    const { kind, org, repo, issues, prNumber } = args;

    // Validation
    if (!org || org.trim() === "") {
      throw new Error("org must be non-empty");
    }
    if (!repo || repo.trim() === "") {
      throw new Error("repo must be non-empty");
    }
    if (kind === "run") {
      if (!issues || issues.length === 0) {
        throw new Error("kind 'run' requires non-empty issues array");
      }
    }
    if (kind === "fix" || kind === "review") {
      if (prNumber === undefined) {
        throw new Error(`kind '${kind}' requires prNumber`);
      }
    }

    const proposalId = await ctx.db.insert("batchProposals", {
      ...args,
      status: "pending",
    });

    return proposalId;
  },
});

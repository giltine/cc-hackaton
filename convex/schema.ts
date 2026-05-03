import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { channelValidator } from "./notificationChannels";
import { orgValidator } from "./orgs";
import { requestedFromValidator } from "./schemas/batchRuns";

// Anthropic-shaped content blocks for chat messages
const contentBlockValidator = v.union(
  v.object({ type: v.literal("text"), text: v.string() }),
  v.object({ 
    type: v.literal("tool_use"), 
    id: v.string(), 
    name: v.string(), 
    input: v.any() 
  }),
  v.object({ 
    type: v.literal("tool_result"), 
    tool_use_id: v.string(), 
    content: v.string() 
  }),
);

export default defineSchema({
  chatTypes: defineTable({
    slug: v.string(),
    label: v.string(),
    description: v.string(),
    icon: v.optional(v.string()),
    systemPromptTemplate: v.string(),
    defaultDocs: v.array(
      v.object({
        repoSlug: v.string(),
        path: v.string(),
        label: v.optional(v.string()),
      }),
    ),
    mcpServers: v.array(v.string()),
    allowedTools: v.optional(v.array(v.string())),
    initDialog: v.union(
      v.literal("none"),
      v.literal("issue_picker"),
      v.literal("pr_picker"),
    ),
    canSpawnAgents: v.boolean(),
    sortOrder: v.number(),
  }).index("by_slug", ["slug"]),

  chats: defineTable({
    title: v.string(),
    typeId: v.id("chatTypes"),
    projectId: v.optional(v.id("projects")),
    tags: v.array(v.string()),
    contextParams: v.optional(v.any()),
    state: v.union(v.literal("active"), v.literal("archived")),
    // Agent session state. Saved after first turn, resumed via --resume on subsequent turns.
    sessionId: v.optional(v.string()),
    runner: v.optional(v.union(v.literal("claude"), v.literal("bob"))),
    lastMessageAt: v.number(),
    lastMessagePreview: v.optional(v.string()),
    messageCount: v.number(),
    createdAt: v.number(),
    createdBy: v.optional(v.string()),
  })
    .index("by_lastMessage", ["lastMessageAt"])
    .index("by_project_lastMessage", ["projectId", "lastMessageAt"])
    .index("by_type_lastMessage", ["typeId", "lastMessageAt"])
    .index("by_state_lastMessage", ["state", "lastMessageAt"]),

  messages: defineTable({
    chatId: v.id("chats"),
    role: v.union(v.literal("user"), v.literal("assistant"), v.literal("system")),
    // Anthropic-shaped content blocks (text, tool_use, tool_result).
    content: v.array(contentBlockValidator),
    // For assistant messages that called spawn_agent: the resulting batchRun.
    spawnedBatchRunId: v.optional(v.id("batchRuns")),
    inputTokens: v.optional(v.number()),
    outputTokens: v.optional(v.number()),
    status: v.union(
      v.literal("ok"),
      v.literal("running"),
      v.literal("error"),
      v.literal("cancelled"),
    ),
    errorMessage: v.optional(v.string()),
    createdAt: v.number(),
  }).index("by_chat", ["chatId", "createdAt"]),

  batchProposals: defineTable({
    chatId: v.id("chats"),
    messageId: v.id("messages"),
    status: v.union(
      v.literal("pending"),
      v.literal("approved"),  // Reserved for future delayed-spawn workflow
      v.literal("rejected"),
      v.literal("spawned"),
    ),
    // batchRun shape mirrors batchRuns
    kind: v.union(v.literal("run"), v.literal("fix"), v.literal("review")),
    org: v.string(),
    repo: v.string(),
    issues: v.optional(v.array(v.number())),
    prNumber: v.optional(v.number()),
    runner: v.union(v.literal("claude"), v.literal("bob")),
    // human-readable summary for the card
    title: v.optional(v.string()),
    rationale: v.optional(v.string()),
    // set when status flips to "spawned"
    batchRunId: v.optional(v.id("batchRuns")),
  })
    .index("by_message", ["messageId"])
    .index("by_chat", ["chatId"]),

  injectedDocs: defineTable({
    repoSlug: v.string(),
    path: v.string(),
    ref: v.string(),
    content: v.string(),
    contentHash: v.string(),
    byteSize: v.number(),
    fetchedAt: v.number(),
    fetchError: v.optional(v.string()),
  }).index("by_path", ["repoSlug", "path", "ref"]),

  projects: defineTable({
    org: orgValidator,
    repo: v.string(),
    displayName: v.string(),
    hasDokploy: v.boolean(),
    devAppUrl: v.optional(v.string()),
    labelIds: v.optional(v.record(v.string(), v.number())),
    rebuildable: v.optional(v.boolean()),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_org_repo", ["org", "repo"]),

  environments: defineTable({
    projectId: v.id("projects"),
    name: v.string(),
    kind: v.union(
      v.literal("production"),
      v.literal("dev"),
      v.literal("local"),
    ),
    isPrBranchTarget: v.boolean(),

    // Dokploy resource IDs (populated when the environment is provisioned)
    dokployProjectId: v.optional(v.string()),
    dokployEnvironmentId: v.optional(v.string()),
    dokployNextjsServiceId: v.optional(v.string()),
    dokployConvexServiceId: v.optional(v.string()),
    dokployPostgresServiceId: v.optional(v.string()),
    dokployTarget: v.string(),

    // Public URLs
    appUrl: v.optional(v.string()),
    convexUrl: v.optional(v.string()),

    // Deployment state (updated by presas after each deploy)
    currentBranch: v.optional(v.string()),
    lastDeployedAt: v.optional(v.number()),
    lastDeployStatus: v.optional(v.string()),

    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_project", ["projectId"])
    .index("by_project_kind", ["projectId", "kind"])
    .index("by_pr_target", ["projectId", "isPrBranchTarget"]),

  // Links a Telegram chat to a better-auth user. Keycloak-sub lookups go
  // through better-auth's `account` table instead; Telegram isn't an OIDC
  // provider, so it gets its own extension table. `userId` is a raw
  // string because better-auth's `user` table lives in a separate Convex
  // component namespace and is not addressable via `v.id("user")`.
  telegramIdentities: defineTable({
    userId: v.string(),
    telegramChatId: v.number(),
    createdAt: v.number(),
  })
    .index("by_telegram", ["telegramChatId"])
    .index("by_user", ["userId"]),

  batchRuns: defineTable({
    projectId: v.id("projects"),
    kind: v.union(
      v.literal("run"),
      v.literal("fix"),
      v.literal("review"),
      v.literal("triage"),
      v.literal("unpack"),
      v.literal("deploy"),
      v.literal("rebuild"),
      v.literal("provision"),
      v.literal("chat_message"),
    ),
    params: v.object({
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
    }),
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
    requestedBy: v.string(), // better-auth user._id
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
  })
    .index("by_state_created", ["state", "createdAt"])
    .index("by_executor_state", ["executorId", "state"])
    .index("by_project", ["projectId"])
    .index("by_project_kind_state", ["projectId", "kind", "state"])
    .index("by_pr_number", ["projectId", "prNumber"]),

  // Mirror of open pull requests across every tracked project. Rows are
  // kept fresh by the Forgejo org webhook handler in
  // `convex/forgejoWebhooks/` — `opened`/`reopened`/`edited`/`synchronized`
  // upsert a row, `closed` deletes it. There is no `state` column because
  // closed PRs never live here. `syncedAt` is Date.now() at write time so
  // we can spot drift between webhook delivery and `forgejoUpdatedAt`.
  pullRequests: defineTable({
    org: orgValidator,
    repo: v.string(),
    number: v.number(),
    title: v.string(),
    htmlUrl: v.string(),
    forgejoUpdatedAt: v.number(),
    syncedAt: v.number(),
  })
    .index("by_org_repo", ["org", "repo"])
    .index("by_org_repo_number", ["org", "repo", "number"]),

  // Last-reconciled-at watermark for the client-triggered `reconcileOrg`
  // action. Rate-limits org-page-mount reconciles so rapid navigation
  // doesn't hammer Forgejo + Convex. Only written by `reconcileOrg`; the
  // 10-minute `backfillAll` cron and the webhook path don't touch it.
  orgReconcileState: defineTable({
    org: orgValidator,
    lastReconciledAt: v.number(),
  }).index("by_org", ["org"]),

  runLogs: defineTable({
    batchRunId: v.id("batchRuns"),
    chunk: v.string(),
    seq: v.number(),
    createdAt: v.number(),
  }).index("by_batch_seq", ["batchRunId", "seq"]),

  notifications: defineTable({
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
  })
    .index("by_created", ["createdAt"])
    .index("by_unread", ["readAt", "createdAt"]),
});

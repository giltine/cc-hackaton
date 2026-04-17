import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  projects: defineTable({
    org: v.string(),
    repo: v.string(),
    displayName: v.string(),
    hasDokploy: v.boolean(),
    devAppUrl: v.optional(v.string()),
    labelIds: v.optional(v.record(v.string(), v.number())),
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
    .index("by_pr_target", ["projectId", "isPrBranchTarget"]),

  users: defineTable({
    keycloakSub: v.optional(v.string()),
    telegramChatId: v.optional(v.number()),
    displayName: v.string(),
    createdAt: v.number(),
  })
    .index("by_keycloak", ["keycloakSub"])
    .index("by_telegram", ["telegramChatId"]),

  issueSnapshots: defineTable({
    projectId: v.id("projects"),
    forgejoIndex: v.number(),
    title: v.string(),
    state: v.union(v.literal("open"), v.literal("closed")),
    labels: v.array(v.string()),
    body: v.string(),
    refreshedAt: v.number(),
  })
    .index("by_project_state", ["projectId", "state"])
    .index("by_project_index", ["projectId", "forgejoIndex"]),

  batchRuns: defineTable({
    projectId: v.id("projects"),
    kind: v.union(
      v.literal("run"),
      v.literal("fix"),
      v.literal("resume"),
      v.literal("review"),
      v.literal("triage"),
      v.literal("unpack"),
      v.literal("deploy"),
      v.literal("rebuild"),
      v.literal("discard"),
    ),
    params: v.object({
      issues: v.optional(v.array(v.number())),
      prNumber: v.optional(v.number()),
      branch: v.optional(v.string()),
      tool: v.optional(v.string()),
      skipIssues: v.optional(v.array(v.number())),
      environmentId: v.optional(v.id("environments")),
    }),
    state: v.union(
      v.literal("pending"),
      v.literal("claimed"),
      v.literal("running"),
      v.literal("completed"),
      v.literal("failed"),
      v.literal("halted"),
    ),
    requestedBy: v.id("users"),
    requestedFrom: v.union(v.literal("cc"), v.literal("telegram")),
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
    .index("by_pr_number", ["projectId", "prNumber"]),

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
    deliveredTo: v.array(
      v.union(
        v.literal("cc"),
        v.literal("telegram"),
        v.literal("ntfy"),
      ),
    ),
    readAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_created", ["createdAt"])
    .index("by_unread", ["readAt", "createdAt"]),
});

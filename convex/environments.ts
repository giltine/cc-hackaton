import { ConvexError, v } from "convex/values";
import { mutation, type QueryCtx, query } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { listDokployTargetSummaries } from "../lib/config/dokployTargets";

export const envKindValidator = v.union(
  v.literal("production"),
  v.literal("dev"),
  v.literal("local"),
);

const assertDokployTargetExists = (name: string) => {
  const summaries = listDokployTargetSummaries();
  if (!summaries.some((s) => s.name === name)) {
    throw new ConvexError({
      code: "UNKNOWN_DOKPLOY_TARGET",
      name,
      known: summaries.map((s) => s.name),
    });
  }
};

const assertProjectExists = async (
  ctx: QueryCtx,
  projectId: Id<"projects">,
) => {
  const project = await ctx.db.get(projectId);
  if (!project) {
    throw new ConvexError({ code: "PROJECT_NOT_FOUND" });
  }
};

/**
 * `production` must be unique per project — a second row would let two
 * parallel deploys race for the same domain. `dev` and `local` are
 * intentionally allowed to repeat.
 */
const assertNoDuplicateProductionEnv = async (
  ctx: QueryCtx,
  projectId: Id<"projects">,
  kind: "production" | "dev" | "local",
) => {
  if (kind !== "production") return;
  const existing = await ctx.db
    .query("environments")
    .withIndex("by_project", (q) => q.eq("projectId", projectId))
    .filter((q) => q.eq(q.field("kind"), kind))
    .first();
  if (existing) {
    throw new ConvexError({
      code: "ENVIRONMENT_KIND_ALREADY_EXISTS",
      kind,
    });
  }
};

export const environmentValidator = v.object({
  _id: v.id("environments"),
  _creationTime: v.number(),
  projectId: v.id("projects"),
  name: v.string(),
  kind: envKindValidator,
  isPrBranchTarget: v.boolean(),
  dokployProjectId: v.optional(v.string()),
  dokployEnvironmentId: v.optional(v.string()),
  dokployNextjsServiceId: v.optional(v.string()),
  dokployConvexServiceId: v.optional(v.string()),
  dokployPostgresServiceId: v.optional(v.string()),
  dokployTarget: v.string(),
  appUrl: v.optional(v.string()),
  convexUrl: v.optional(v.string()),
  currentBranch: v.optional(v.string()),
  lastDeployedAt: v.optional(v.number()),
  lastDeployStatus: v.optional(v.string()),
  createdAt: v.number(),
  updatedAt: v.number(),
});

/**
 * List all environments belonging to a project, in insertion order.
 */
export const listByProject = query({
  args: { projectId: v.id("projects") },
  returns: v.array(environmentValidator),
  handler: (ctx, { projectId }) =>
    ctx.db
      .query("environments")
      .withIndex("by_project", (q) => q.eq("projectId", projectId))
      .collect(),
});

/**
 * Create a new environment row for a project. Validates that
 * `dokployTarget` refers to a name configured in `DOKPLOY_TARGETS`.
 *
 * `dokployConvexServiceId` and `dokployPostgresServiceId` are not
 * exposed here — they remain optional in the schema for future
 * provisioning flows, but no caller sets them at creation time.
 */
export const create = mutation({
  args: {
    projectId: v.id("projects"),
    name: v.string(),
    kind: envKindValidator,
    isPrBranchTarget: v.boolean(),
    dokployTarget: v.string(),
    dokployProjectId: v.optional(v.string()),
    dokployEnvironmentId: v.optional(v.string()),
    dokployNextjsServiceId: v.optional(v.string()),
    appUrl: v.optional(v.string()),
    convexUrl: v.optional(v.string()),
  },
  returns: v.id("environments"),
  handler: async (ctx, args) => {
    assertDokployTargetExists(args.dokployTarget);
    await Promise.all([
      assertProjectExists(ctx, args.projectId),
      assertNoDuplicateProductionEnv(ctx, args.projectId, args.kind),
    ]);
    const now = Date.now();
    return ctx.db.insert("environments", {
      ...args,
      createdAt: now,
      updatedAt: now,
    });
  },
});

/**
 * cc-side trigger for the provision flow: creates a placeholder env row
 * with no Dokploy resource IDs and enqueues a `provision` batchRun that
 * presas claims to actually provision the resources. presas fills in the
 * Dokploy IDs / urls afterwards via `record-provision`.
 *
 * Unlike `create` (which registers already-provisioned resources by ID),
 * this is for the UI/Telegram/CLI flow where the user kicks off
 * provisioning from scratch.
 *
 * `dokployProjectId` is optional — pass it to reuse an existing Dokploy
 * project (e.g. one that already holds prod); omit to let presas create a
 * fresh one.
 *
 * Both writes happen in a single Convex transaction via `ctx.runMutation`
 * so the env row and its batchRun land together or not at all.
 */
export const provision = mutation({
  args: {
    projectId: v.id("projects"),
    name: v.string(),
    kind: envKindValidator,
    isPrBranchTarget: v.boolean(),
    dokployTarget: v.string(),
    dokployProjectId: v.optional(v.string()),
    requestedBy: v.string(),
  },
  returns: v.id("environments"),
  handler: async (ctx, args) => {
    assertDokployTargetExists(args.dokployTarget);
    await Promise.all([
      assertProjectExists(ctx, args.projectId),
      assertNoDuplicateProductionEnv(ctx, args.projectId, args.kind),
    ]);
    const now = Date.now();
    const environmentId = await ctx.db.insert("environments", {
      projectId: args.projectId,
      name: args.name,
      kind: args.kind,
      isPrBranchTarget: args.isPrBranchTarget,
      dokployTarget: args.dokployTarget,
      dokployProjectId: args.dokployProjectId,
      createdAt: now,
      updatedAt: now,
    });
    await ctx.runMutation(internal.stampas.internal.batchRunsEnqueue, {
      projectId: args.projectId,
      kind: "provision",
      params: { environmentId },
      requestedBy: args.requestedBy,
      requestedFrom: "cc",
    });
    return environmentId;
  },
});

/**
 * Patch an existing environment. Every field is optional so the caller
 * can update only what changed. `projectId` is intentionally not
 * patchable — moving an environment between projects is not a
 * meaningful operation; delete + recreate instead.
 *
 * `dokployTarget` validation runs only when the field is present in the
 * patch — the caller can legitimately omit it.
 */
export const update = mutation({
  args: {
    id: v.id("environments"),
    name: v.optional(v.string()),
    kind: v.optional(envKindValidator),
    isPrBranchTarget: v.optional(v.boolean()),
    dokployTarget: v.optional(v.string()),
    dokployProjectId: v.optional(v.string()),
    dokployEnvironmentId: v.optional(v.string()),
    dokployNextjsServiceId: v.optional(v.string()),
    appUrl: v.optional(v.string()),
    convexUrl: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, { id, ...patch }) => {
    if (patch.dokployTarget !== undefined) {
      assertDokployTargetExists(patch.dokployTarget);
    }
    if (patch.kind === "production") {
      const current = await ctx.db.get(id);
      if (!current) {
        throw new ConvexError({ code: "NOT_FOUND", entity: "environment" });
      }
      if (current.kind !== "production") {
        await assertNoDuplicateProductionEnv(ctx, current.projectId, "production");
      }
    }
    await ctx.db.patch(id, { ...patch, updatedAt: Date.now() });
    return null;
  },
});

/**
 * Delete an environment by id. No cascade — callers that reference
 * `environments._id` elsewhere are responsible for their own cleanup.
 */
export const remove = mutation({
  args: { id: v.id("environments") },
  returns: v.null(),
  handler: async (ctx, { id }) => {
    await ctx.db.delete(id);
    return null;
  },
});

import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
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
  dokployTarget: v.optional(v.string()),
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
    const now = Date.now();
    return ctx.db.insert("environments", {
      ...args,
      createdAt: now,
      updatedAt: now,
    });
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

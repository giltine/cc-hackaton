/**
 * Public Convex API for the CC frontend to enqueue and observe `batchRuns`
 * rows. This module is the browser-authenticated counterpart to the
 * stampas-only `internalMutation`s in `convex/stampas/internal.ts`:
 *
 *   - `convex/stampas/internal.ts` — server-to-server, called only from
 *     `/api/stampas/*` HTTP routes gated by the shared-secret header.
 *   - `convex/batchRuns.ts` (this file) — browser clients with a better-auth
 *     session (Keycloak-backed). Identity comes from the session, never from
 *     the caller's arguments.
 *
 * IMPORTANT: `kindValidator` and `paramsValidator` below duplicate the
 * definitions in `convex/stampas/internal.ts`. If either side changes shape,
 * both files must be updated. A shared source-of-truth module could replace
 * the duplication, but the two call sites have different semantics (internal
 * vs. public, spoofable vs. session-derived identity), so coupling them
 * prematurely risks forcing future changes to be bigger than they need to be.
 */

import { ConvexError, v, type Infer } from "convex/values";
import {
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { authComponent } from "./auth";

const kindValidator = v.union(
  v.literal("run"),
  v.literal("fix"),
  v.literal("review"),
  v.literal("triage"),
  v.literal("unpack"),
  v.literal("deploy"),
  v.literal("rebuild"),
);

const paramsValidator = v.object({
  issues: v.optional(v.array(v.number())),
  prNumber: v.optional(v.number()),
  branch: v.optional(v.string()),
  tool: v.optional(v.string()),
  skipIssues: v.optional(v.array(v.number())),
  environmentId: v.optional(v.id("environments")),
  resume: v.optional(v.boolean()),
  discard: v.optional(v.boolean()),
});

const batchRunStateValidator = v.union(
  v.literal("pending"),
  v.literal("claimed"),
  v.literal("running"),
  v.literal("completed"),
  v.literal("failed"),
  v.literal("halted"),
);

type BatchRunState = Infer<typeof batchRunStateValidator>;
type BatchRunKind = Infer<typeof kindValidator>;

const REBUILD_IN_FLIGHT_STATES: readonly BatchRunState[] = [
  "pending",
  "claimed",
  "running",
];

// A `run` stays "active" in `failed` too (not just the in-flight triple) —
// `failed` only transitions to `halted` via explicit discard.
const RUN_ACTIVE_STATES: readonly BatchRunState[] = [
  "pending",
  "claimed",
  "running",
  "failed",
];

/**
 * Find the most recent `batchRuns` row matching `projectId` + `kind` + any of
 * `states`, or `null` if none exist. Uses the `by_project_kind_state`
 * composite index to scan only rows in the requested states (one index range
 * per state), rather than collecting every run under the project.
 */
async function findMostRecentByProjectKindStates(
  ctx: QueryCtx,
  projectId: Id<"projects">,
  kind: BatchRunKind,
  states: readonly BatchRunState[],
) {
  const candidates = await Promise.all(
    states.map((state) =>
      ctx.db
        .query("batchRuns")
        .withIndex("by_project_kind_state", (q) =>
          q
            .eq("projectId", projectId)
            .eq("kind", kind)
            .eq("state", state),
        )
        .order("desc")
        .first(),
    ),
  );
  let best: (typeof candidates)[number] = null;
  for (const row of candidates) {
    if (row && (!best || row._creationTime > best._creationTime)) {
      best = row;
    }
  }
  return best;
}

/**
 * Find the current in-flight rebuild for a project, if any. Shared by
 * `enqueueRebuild` (to reject overlapping requests) and `activeRebuildByProject`
 * (to drive UI disabled state) so both views agree on what "active" means.
 */
async function findActiveRebuild(ctx: QueryCtx, projectId: Id<"projects">) {
  return findMostRecentByProjectKindStates(
    ctx,
    projectId,
    "rebuild",
    REBUILD_IN_FLIGHT_STATES,
  );
}

/**
 * Find the current active run for a project, if any. See `RUN_ACTIVE_STATES`
 * for why `failed` is treated as active alongside the in-flight states.
 */
async function findActiveRun(ctx: QueryCtx, projectId: Id<"projects">) {
  return findMostRecentByProjectKindStates(
    ctx,
    projectId,
    "run",
    RUN_ACTIVE_STATES,
  );
}

/**
 * Enqueue a `pending` batchRuns row on behalf of the currently-authenticated
 * CC user.
 *
 * Invariants:
 *   - `requestedBy` is derived from the session (`authComponent.safeGetAuthUser`);
 *     callers cannot spoof identity.
 *   - `requestedFrom` is always `"cc"` — this is the browser-authenticated
 *     entry point, not the telegram or stampas path.
 *
 * Throws `ConvexError({ code: "UNAUTHENTICATED" })` if no session is present,
 * and `ConvexError({ code: "PROJECT_NOT_FOUND" })` if the projectId does not
 * resolve. Authorization beyond "is there a session" is intentionally out of
 * scope; role-based gating is a separate future concern.
 */
export const enqueueFromCC = mutation({
  args: {
    projectId: v.id("projects"),
    kind: kindValidator,
    params: paramsValidator,
  },
  returns: v.id("batchRuns"),
  handler: async (ctx, { projectId, kind, params }) => {
    const [user, project] = await Promise.all([
      authComponent.safeGetAuthUser(ctx),
      ctx.db.get(projectId),
    ]);
    if (!user) {
      throw new ConvexError({ code: "UNAUTHENTICATED" });
    }
    if (!project) {
      throw new ConvexError({ code: "PROJECT_NOT_FOUND" });
    }

    return await ctx.db.insert("batchRuns", {
      projectId,
      kind,
      params,
      state: "pending",
      requestedBy: user._id as string,
      requestedFrom: "cc",
      createdAt: Date.now(),
    });
  },
});

/**
 * Shared body for `resumeFailedRun` / `discardFailedRun`: find the most
 * recent failed `kind: "run"` row for a project and transition it back to
 * `pending` with the given flag set. Mutual-exclusion between `resume` and
 * `discard` matters — if a previous attempt set one flag, the next attempt
 * must clear it so stampas doesn't see both on dispatch.
 */
async function transitionFailedRunToPending(
  ctx: MutationCtx,
  projectId: Id<"projects">,
  flag: "resume" | "discard",
): Promise<Id<"batchRuns">> {
  const [user, project] = await Promise.all([
    authComponent.safeGetAuthUser(ctx),
    ctx.db.get(projectId),
  ]);
  if (!user) {
    throw new ConvexError({ code: "UNAUTHENTICATED" });
  }
  if (!project) {
    throw new ConvexError({ code: "PROJECT_NOT_FOUND" });
  }

  const row = await findMostRecentByProjectKindStates(ctx, projectId, "run", [
    "failed",
  ]);
  if (!row) {
    throw new ConvexError({ code: "NO_FAILED_RUN" });
  }

  await ctx.db.patch(row._id, {
    state: "pending",
    params: {
      ...row.params,
      resume: flag === "resume" ? true : undefined,
      discard: flag === "discard" ? true : undefined,
    },
    errorMessage: undefined,
  });
  return row._id;
}

/**
 * Transition the most recent failed `kind: "run"` row for a project back to
 * `pending` with `params.resume = true`. Replaces the old flow of enqueueing
 * a new `kind: "resume"` row — stampas reads the flag on `kind: "run"` and
 * dispatches to `vairas run --resume`.
 */
export const resumeFailedRun = mutation({
  args: { projectId: v.id("projects") },
  returns: v.id("batchRuns"),
  handler: async (ctx, { projectId }) =>
    transitionFailedRunToPending(ctx, projectId, "resume"),
});

/**
 * Mirror of `resumeFailedRun` that dispatches to `vairas run --discard`.
 */
export const discardFailedRun = mutation({
  args: { projectId: v.id("projects") },
  returns: v.id("batchRuns"),
  handler: async (ctx, { projectId }) =>
    transitionFailedRunToPending(ctx, projectId, "discard"),
});

/**
 * Enqueue a `rebuild` batchRun. The `tool` param is derived server-side from
 * `project.repo` so clients can't spoof which tool gets rebuilt — only
 * projects flagged `rebuildable` can be enqueued at all.
 */
export const enqueueRebuild = mutation({
  args: {
    projectId: v.id("projects"),
  },
  returns: v.id("batchRuns"),
  handler: async (ctx, { projectId }) => {
    const [user, project] = await Promise.all([
      authComponent.safeGetAuthUser(ctx),
      ctx.db.get(projectId),
    ]);
    if (!user) {
      throw new ConvexError({ code: "UNAUTHENTICATED" });
    }
    if (!project) {
      throw new ConvexError({ code: "PROJECT_NOT_FOUND" });
    }
    if (project.rebuildable !== true) {
      throw new ConvexError({ code: "NOT_REBUILDABLE" });
    }

    const active = await findActiveRebuild(ctx, projectId);
    if (active) {
      throw new ConvexError({ code: "REBUILD_IN_FLIGHT" });
    }

    return await ctx.db.insert("batchRuns", {
      projectId,
      kind: "rebuild",
      params: { tool: project.repo },
      state: "pending",
      requestedBy: user._id as string,
      requestedFrom: "cc",
      createdAt: Date.now(),
    });
  },
});

export const activeRunByProject = query({
  args: { projectId: v.id("projects") },
  returns: v.union(
    v.object({
      _id: v.id("batchRuns"),
      state: batchRunStateValidator,
      createdAt: v.number(),
      params: v.object({
        issues: v.optional(v.array(v.number())),
      }),
      prNumber: v.optional(v.number()),
      branchName: v.optional(v.string()),
      errorMessage: v.optional(v.string()),
    }),
    v.null(),
  ),
  handler: async (ctx, { projectId }) => {
    const match = await findActiveRun(ctx, projectId);
    if (!match) return null;
    return {
      _id: match._id,
      state: match.state,
      createdAt: match.createdAt,
      params: {
        issues: match.params.issues,
      },
      prNumber: match.prNumber,
      branchName: match.branchName,
      errorMessage: match.errorMessage,
    };
  },
});

export const activeRebuildByProject = query({
  args: { projectId: v.id("projects") },
  returns: v.union(
    v.object({
      _id: v.id("batchRuns"),
      state: batchRunStateValidator,
      createdAt: v.number(),
    }),
    v.null(),
  ),
  handler: async (ctx, { projectId }) => {
    const match = await findActiveRebuild(ctx, projectId);
    if (!match) return null;
    return {
      _id: match._id,
      state: match.state,
      createdAt: match.createdAt,
    };
  },
});

/**
 * Return the most recent `batchRuns` row for a given
 * `{projectId, kind, prNumber}` triple, or `null` if no such row exists.
 *
 * Used by the CC frontend to gate button state: callers treat `pending`,
 * `claimed`, and `running` as "in flight" (disable + spinner) and any
 * terminal state (`completed`, `failed`, `halted`) as "idle" (clickable).
 * A `null` return means "no matching run has ever been enqueued".
 *
 * Walks the `by_project` index in descending `_creationTime` order and filters
 * on `kind` + `params.prNumber` in the handler. We can't use the
 * `by_pr_number` index here because the top-level `prNumber` field is only
 * patched on terminal transitions (in `batchRunsComplete`), and only for
 * kinds that produce a PR — so pending/claimed/running rows inserted by
 * `enqueueFromCC` (which populates `params.prNumber` but not the top-level
 * field) would be invisible to an index scan. Per-project volume is bounded
 * enough that this scan is cheap, and it also correctly matches rows written
 * through any future code path that forgets to mirror the field.
 */
export const latestByProjectKindPr = query({
  args: {
    projectId: v.id("projects"),
    kind: kindValidator,
    prNumber: v.number(),
  },
  returns: v.union(
    v.object({
      _id: v.id("batchRuns"),
      state: batchRunStateValidator,
      createdAt: v.number(),
    }),
    v.null(),
  ),
  handler: async (ctx, { projectId, kind, prNumber }) => {
    const rows = await ctx.db
      .query("batchRuns")
      .withIndex("by_project", (q) => q.eq("projectId", projectId))
      .order("desc")
      .collect();

    const match = rows.find(
      (r) => r.kind === kind && r.params.prNumber === prNumber,
    );
    if (!match) return null;
    return {
      _id: match._id,
      state: match.state,
      createdAt: match.createdAt,
    };
  },
});

const latestRunValidator = v.union(
  v.object({
    _id: v.id("batchRuns"),
    state: batchRunStateValidator,
    createdAt: v.number(),
  }),
  v.null(),
);

const PR_KINDS = ["review", "triage", "fix"] as const;
type PrKind = (typeof PR_KINDS)[number];

/**
 * Batched variant of `latestByProjectKindPr` that returns the latest run for
 * each of the `review`, `triage`, and `fix` kinds for a given
 * `(projectId, prNumber)` in a single subscription. UI code (notably
 * `PullRequestSubCard`) renders three kind-specific buttons per PR, so
 * coalescing them into one query avoids 3× the subscription count when many
 * PRs are listed in parallel.
 *
 * Same scan strategy as `latestByProjectKindPr`: walk the `by_project` index
 * in descending `_creationTime` order and filter in the handler — see that
 * query's comment for why we don't use the `by_pr_number` index.
 */
export const latestByProjectPrAllKinds = query({
  args: {
    projectId: v.id("projects"),
    prNumber: v.number(),
  },
  returns: v.object({
    review: latestRunValidator,
    triage: latestRunValidator,
    fix: latestRunValidator,
  }),
  handler: async (ctx, { projectId, prNumber }) => {
    const rows = await ctx.db
      .query("batchRuns")
      .withIndex("by_project", (q) => q.eq("projectId", projectId))
      .order("desc")
      .collect();

    const result: Record<PrKind, Infer<typeof latestRunValidator>> = {
      review: null,
      triage: null,
      fix: null,
    };

    const isPrKind = (k: string): k is PrKind =>
      (PR_KINDS as readonly string[]).includes(k);

    for (const r of rows) {
      if (r.params.prNumber !== prNumber) continue;
      if (!isPrKind(r.kind) || result[r.kind] !== null) continue;
      result[r.kind] = {
        _id: r._id,
        state: r.state,
        createdAt: r.createdAt,
      };
      if (result.review && result.triage && result.fix) break;
    }

    return result;
  },
});

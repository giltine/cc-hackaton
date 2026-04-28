/**
 * Shared helper for enqueueing an auto-deploy `batchRun` against a
 * project's PR-branch-target environment. Used by both the Forgejo PR
 * webhook handler (open/reopen) and the post-`run`/`fix` completion path
 * in `batchRunsComplete`. Both call sites must apply the same
 * multi-target guard, in-flight dedupe, and `requestedBy` resolution;
 * centralizing keeps them in lockstep.
 */

import { internal } from "./_generated/api";
import type { MutationCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { getAutoDeployUserId } from "./_constants";
import { BATCH_RUN_IN_FLIGHT_STATES } from "./batchRuns";

/**
 * Enqueue a `deploy` batchRun for the project's PR-branch-target
 * environment if one is configured and no equivalent deploy is already
 * in-flight. Silently no-ops on missing config, missing seed, or
 * duplicate; never throws for a routine "skip" condition so callers can
 * invoke this without guarding the surrounding mutation.
 *
 * Returns the new batchRun id when one is enqueued, or `null` for a
 * skip.
 */
export async function enqueueDeployForPrTarget(
  ctx: MutationCtx,
  args: {
    projectId: Id<"projects">;
    branch: string;
    prNumber: number;
    /** `org/repo` slug; used only for log messages. */
    slug: string;
  },
): Promise<Id<"batchRuns"> | null> {
  const { projectId, branch, prNumber, slug } = args;

  // Treat a missing/reverted seed as a routine skip so the caller's
  // surrounding work isn't rolled back.
  let requestedBy: string;
  try {
    requestedBy = getAutoDeployUserId();
  } catch (error) {
    console.warn(
      `Auto-deploy skipped: AUTO_DEPLOY_USER_ID unavailable for ${slug} (pr=#${prNumber}): ${error instanceof Error ? error.message : String(error)}`,
    );
    return null;
  }

  const prTargets = await ctx.db
    .query("environments")
    .withIndex("by_pr_target", (q) =>
      q.eq("projectId", projectId).eq("isPrBranchTarget", true),
    )
    .collect();

  if (prTargets.length === 0) {
    console.log(
      `Auto-deploy skipped: no PR-branch-target environment for ${slug} (pr=#${prNumber} branch=${branch})`,
    );
    return null;
  }
  // Schema has no uniqueness constraint on `isPrBranchTarget: true`, so
  // if more than one env is flagged we can't pick a stable target — any
  // edit to an old env row could silently flip auto-deploy to the wrong
  // env. Refuse to enqueue and surface the misconfiguration instead.
  if (prTargets.length > 1) {
    console.warn(
      `Auto-deploy skipped: ${prTargets.length} PR-branch-target environments found for ${slug} (pr=#${prNumber}); exactly one must be flagged. Candidates: ${prTargets.map((e) => e._id).join(", ")}`,
    );
    return null;
  }
  const target = prTargets[0];

  // Index-fanout over `by_project_kind_state` to scan only in-flight
  // rows; the env+branch match has no covered index so we filter
  // in-memory. Same shape as `findMostRecentByProjectKindStates` in
  // convex/batchRuns.ts.
  const candidates = (
    await Promise.all(
      BATCH_RUN_IN_FLIGHT_STATES.map((state) =>
        ctx.db
          .query("batchRuns")
          .withIndex("by_project_kind_state", (q) =>
            q
              .eq("projectId", projectId)
              .eq("kind", "deploy")
              .eq("state", state),
          )
          .collect(),
      ),
    )
  ).flat();
  const inFlight = candidates.find(
    (r) =>
      r.params.environmentId === target._id && r.params.branch === branch,
  );
  if (inFlight) {
    console.log(
      `Auto-deploy skipped: batchRun ${inFlight._id} already in-flight for env=${target._id} branch=${branch}`,
    );
    return null;
  }

  const batchRunId = await ctx.db.insert("batchRuns", {
    projectId,
    kind: "deploy",
    state: "pending",
    requestedFrom: "cc-webhook",
    requestedBy,
    params: {
      branch,
      environmentId: target._id,
    },
    prNumber,
    branchName: branch,
    createdAt: Date.now(),
  });
  await ctx.scheduler.runAfter(0, internal.stampas.webhook.kick, {});
  console.log(
    `Auto-deploy enqueued: batchRun=${batchRunId} project=${slug} pr=#${prNumber} branch=${branch} env=${target._id} target=${target.dokployTarget}`,
  );
  return batchRunId;
}

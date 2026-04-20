/**
 * Reactive read path + one-shot backfill for the `pullRequests` table.
 *
 * Rows are normally kept fresh by the Forgejo webhook handler in
 * `convex/forgejoWebhooks/pullRequest.ts`. `backfillAll` exists to seed
 * the table post-deploy (and to recover from a prolonged webhook
 * outage); it's idempotent and safe to re-run.
 */

import { ConvexError, v } from "convex/values";
import {
  action,
  ActionCtx,
  internalAction,
  internalMutation,
  internalQuery,
  query,
} from "./_generated/server";
import { internal } from "./_generated/api";
import { authComponent } from "./auth";
import { fetchOpenPullRequests } from "./forgejoApi";
import { assertOrgMember } from "./orgMembership";

const pullRequestValidator = v.object({
  _id: v.id("pullRequests"),
  _creationTime: v.number(),
  org: v.string(),
  repo: v.string(),
  number: v.number(),
  title: v.string(),
  htmlUrl: v.string(),
  forgejoUpdatedAt: v.number(),
  syncedAt: v.number(),
});

/**
 * List open PRs for a tracked `(org, repo)` pair, most-recently-updated
 * first. Matches the sort order of the previous on-demand action
 * `forgejo:listOpenPullRequests` so the UI can swap without reshuffling.
 */
export const listByOrgRepo = query({
  args: { org: v.string(), repo: v.string() },
  returns: v.array(pullRequestValidator),
  handler: async (ctx, { org, repo }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) {
      throw new ConvexError({ code: "UNAUTHENTICATED" });
    }
    const rows = await ctx.db
      .query("pullRequests")
      .withIndex("by_org_repo", (q) => q.eq("org", org).eq("repo", repo))
      .collect();
    return rows.sort((a, b) => b.forgejoUpdatedAt - a.forgejoUpdatedAt);
  },
});

// ---------- backfill internals ----------

export const _listProjects = internalQuery({
  args: { org: v.optional(v.string()) },
  returns: v.array(
    v.object({
      org: v.string(),
      repo: v.string(),
    }),
  ),
  handler: async (
    ctx,
    { org },
  ): Promise<Array<{ org: string; repo: string }>> => {
    const projects = org
      ? await ctx.db
          .query("projects")
          .withIndex("by_org_repo", (q) => q.eq("org", org))
          .collect()
      : await ctx.db.query("projects").collect();
    return projects.map((p) => ({ org: p.org, repo: p.repo }));
  },
});

/**
 * Replace the snapshot of open PRs for a single `(org, repo)` pair:
 * upsert every row in `prs` and delete any pre-existing row whose
 * number isn't in the set. Only touches rows for the specified
 * `(org, repo)` — neighbouring projects are untouched.
 */
export const _replaceForRepo = internalMutation({
  args: {
    org: v.string(),
    repo: v.string(),
    prs: v.array(
      v.object({
        number: v.number(),
        title: v.string(),
        htmlUrl: v.string(),
        forgejoUpdatedAt: v.number(),
      }),
    ),
  },
  returns: v.object({
    upserted: v.number(),
    deleted: v.number(),
  }),
  handler: async (
    ctx,
    { org, repo, prs },
  ): Promise<{ upserted: number; deleted: number }> => {
    const existing = await ctx.db
      .query("pullRequests")
      .withIndex("by_org_repo", (q) => q.eq("org", org).eq("repo", repo))
      .collect();
    const existingByNumber = new Map(existing.map((r) => [r.number, r]));

    const now = Date.now();
    let upserted = 0;
    const incoming = new Set<number>();
    for (const pr of prs) {
      incoming.add(pr.number);
      const row = {
        org,
        repo,
        number: pr.number,
        title: pr.title,
        htmlUrl: pr.htmlUrl,
        forgejoUpdatedAt: pr.forgejoUpdatedAt,
        syncedAt: now,
      };
      const prev = existingByNumber.get(pr.number);
      if (prev) {
        await ctx.db.patch(prev._id, row);
      } else {
        await ctx.db.insert("pullRequests", row);
      }
      upserted++;
    }

    let deleted = 0;
    for (const row of existing) {
      if (!incoming.has(row.number)) {
        await ctx.db.delete(row._id);
        deleted++;
      }
    }

    return { upserted, deleted };
  },
});

type ReconcileSummary = {
  repos: number;
  upserted: number;
  deleted: number;
  failed: number;
  skipped?: boolean;
};

const reconcileSummaryValidator = v.object({
  repos: v.number(),
  upserted: v.number(),
  deleted: v.number(),
  failed: v.number(),
  skipped: v.optional(v.boolean()),
});

/**
 * Minimum interval between client-triggered `reconcileOrg` runs for the
 * same org. Sized to swallow StrictMode double-mounts and rapid
 * back-and-forth navigation; the 10-minute `backfillAll` cron still
 * covers longer gaps.
 */
const RECONCILE_ORG_MIN_INTERVAL_MS = 60_000;

/**
 * Atomically claim the reconcile slot for an org — returns `false` if
 * another call stamped `lastReconciledAt` within
 * `RECONCILE_ORG_MIN_INTERVAL_MS`. Running inside a mutation serialises
 * concurrent `reconcileOrg` calls for the same org so only one wins.
 */
export const _claimReconcileSlot = internalMutation({
  args: {
    org: v.union(
      v.literal("giltine"),
      v.literal("kmn"),
      v.literal("ardi"),
      v.literal("zoo"),
    ),
  },
  returns: v.boolean(),
  handler: async (ctx, { org }): Promise<boolean> => {
    const existing = await ctx.db
      .query("orgReconcileState")
      .withIndex("by_org", (q) => q.eq("org", org))
      .unique();
    const now = Date.now();
    if (
      existing &&
      now - existing.lastReconciledAt < RECONCILE_ORG_MIN_INTERVAL_MS
    ) {
      return false;
    }
    if (existing) {
      await ctx.db.patch(existing._id, { lastReconciledAt: now });
    } else {
      await ctx.db.insert("orgReconcileState", { org, lastReconciledAt: now });
    }
    return true;
  },
});

/**
 * Shared reconcile loop for `backfillAll` and `reconcileOrg`: fetch
 * open PRs for each tracked project (optionally filtered to one `org`)
 * and replace its snapshot via `_replaceForRepo`. `label` is used as a
 * log prefix so per-project fetch failures can be traced back to the
 * caller.
 */
async function reconcileProjects(
  ctx: ActionCtx,
  label: string,
  org?: string,
): Promise<ReconcileSummary> {
  const baseUrl = process.env.FORGEJO_URL;
  const token = process.env.FORGEJO_TOKEN;
  if (!baseUrl || !token) {
    throw new ConvexError({ code: "CONFIG_MISSING" });
  }

  const projects = await ctx.runQuery(internal.pullRequests._listProjects, {
    org,
  });

  let upserted = 0;
  let deleted = 0;
  let failed = 0;

  for (const { org: projectOrg, repo } of projects) {
    let prs;
    try {
      prs = await fetchOpenPullRequests(baseUrl, token, projectOrg, repo);
    } catch (err) {
      failed++;
      console.error(`${label}: ${projectOrg}/${repo} fetch failed:`, err);
      continue;
    }

    const result = await ctx.runMutation(
      internal.pullRequests._replaceForRepo,
      {
        org: projectOrg,
        repo,
        prs: prs.map((pr) => ({
          number: pr.number,
          title: pr.title,
          htmlUrl: pr.htmlUrl,
          forgejoUpdatedAt: pr.updatedAt,
        })),
      },
    );
    upserted += result.upserted;
    deleted += result.deleted;
  }

  return { repos: projects.length, upserted, deleted, failed };
}

/**
 * Fetch open PRs for every tracked project and reconcile the
 * `pullRequests` table to match. Idempotent — safe to re-run after a
 * webhook outage. Invoke manually with
 * `bunx convex run pullRequests:backfillAll`; the cron in
 * `convex/crons.ts` also runs this every 10 minutes as a safety net for
 * dropped webhook deliveries. For per-org reconciliation callable from
 * the client, see `reconcileOrg`.
 */
export const backfillAll = internalAction({
  args: {},
  returns: reconcileSummaryValidator,
  handler: (ctx): Promise<ReconcileSummary> =>
    reconcileProjects(ctx, "backfillAll"),
});

/**
 * Per-org variant of `backfillAll`, callable from the client. Fired on
 * org page mount so stale PR rows clear immediately when a user
 * navigates in, without waiting for the 10-minute cron tick.
 *
 * Rate-limited per org via `orgReconcileState` — mounts that arrive
 * within `RECONCILE_ORG_MIN_INTERVAL_MS` of the last run short-circuit
 * with `skipped: true` and do no Forgejo work. StrictMode double-mounts
 * and rapid navigation are absorbed silently; the 10-minute
 * `backfillAll` cron still covers longer outages.
 */
export const reconcileOrg = action({
  args: {
    org: v.union(
      v.literal("giltine"),
      v.literal("kmn"),
      v.literal("ardi"),
      v.literal("zoo"),
    ),
  },
  returns: reconcileSummaryValidator,
  handler: async (ctx, { org }): Promise<ReconcileSummary> => {
    // Membership check precedes the slot claim: a non-member that
    // threw after claiming would lock out members for the 60s window.
    await assertOrgMember(ctx, org);
    const claimed = await ctx.runMutation(
      internal.pullRequests._claimReconcileSlot,
      { org },
    );
    if (!claimed) {
      return {
        repos: 0,
        upserted: 0,
        deleted: 0,
        failed: 0,
        skipped: true,
      };
    }
    return reconcileProjects(ctx, "reconcileOrg", org);
  },
});

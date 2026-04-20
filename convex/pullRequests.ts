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
  internalAction,
  internalMutation,
  internalQuery,
  query,
} from "./_generated/server";
import { internal } from "./_generated/api";
import { authComponent } from "./auth";
import { fetchOpenPullRequests } from "./forgejoApi";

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
  args: {},
  returns: v.array(
    v.object({
      org: v.string(),
      repo: v.string(),
    }),
  ),
  handler: async (ctx): Promise<Array<{ org: string; repo: string }>> => {
    const projects = await ctx.db.query("projects").collect();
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

/**
 * Fetch open PRs for every tracked project and reconcile the
 * `pullRequests` table to match. Idempotent — safe to re-run after a
 * webhook outage. Invoke with
 * `bunx convex run pullRequests:backfillAll`.
 */
export const backfillAll = internalAction({
  args: {},
  returns: v.object({
    repos: v.number(),
    upserted: v.number(),
    deleted: v.number(),
    failed: v.number(),
  }),
  handler: async (
    ctx,
  ): Promise<{
    repos: number;
    upserted: number;
    deleted: number;
    failed: number;
  }> => {
    const baseUrl = process.env.FORGEJO_URL;
    const token = process.env.FORGEJO_TOKEN;
    if (!baseUrl || !token) {
      throw new Error(
        "FORGEJO_URL and FORGEJO_TOKEN must be set in Convex env vars",
      );
    }

    const projects = await ctx.runQuery(
      internal.pullRequests._listProjects,
      {},
    );

    let upserted = 0;
    let deleted = 0;
    let failed = 0;

    for (const { org, repo } of projects) {
      let prs;
      try {
        prs = await fetchOpenPullRequests(baseUrl, token, org, repo);
      } catch (err) {
        failed++;
        console.error(`backfillAll: ${org}/${repo} fetch failed:`, err);
        continue;
      }

      const result = await ctx.runMutation(
        internal.pullRequests._replaceForRepo,
        {
          org,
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
  },
});

/**
 * Handler for Forgejo `pull_request` webhook events. Keeps the
 * `pullRequests` table in sync by upserting on any action that indicates
 * the PR is still open (opened/reopened/edited/synchronized) and deleting
 * when the PR is closed. Unknown actions are logged and ignored.
 *
 * Deliveries for repos we don't have in `projects` are silently accepted
 * (the webhook is configured at the org level and may cover repos we
 * don't track). The HTTP layer has already verified the HMAC signature.
 */

import { v } from "convex/values";
import { internalMutation } from "../_generated/server";
import { isOrg } from "../orgs";

// Actions for which the PR should exist in our mirror. Anything not here
// and not "closed" is logged and ignored (assigned, label_updated, etc.).
const UPSERT_ACTIONS = new Set([
  "opened",
  "reopened",
  "edited",
  "synchronized",
]);

export const handlePullRequestEvent = internalMutation({
  args: { payload: v.any() },
  returns: v.null(),
  handler: async (ctx, { payload }) => {
    const action: unknown = payload?.action;
    const pr: unknown = payload?.pull_request;
    const repo: unknown = payload?.repository;

    if (
      typeof action !== "string" ||
      !isPrPayload(pr) ||
      !isRepoPayload(repo)
    ) {
      console.warn(
        "Forgejo pull_request webhook: unrecognised payload shape, ignoring",
      );
      return null;
    }

    const org = repo.owner.username;
    const repoName = repo.name;

    // The org-level webhook delivers events for every repo in the org;
    // silently ack (via the 204 in http.ts) when we don't track this one.
    // Untracked orgs short-circuit here so the index lookup below can
    // type-narrow `org` against the `projects.org` literal union.
    if (!isOrg(org)) return null;

    const project = await ctx.db
      .query("projects")
      .withIndex("by_org_repo", (q) => q.eq("org", org).eq("repo", repoName))
      .first();
    if (!project) return null;

    const existing = await ctx.db
      .query("pullRequests")
      .withIndex("by_org_repo_number", (q) =>
        q.eq("org", org).eq("repo", repoName).eq("number", pr.number),
      )
      .first();

    if (action === "closed") {
      if (existing) await ctx.db.delete(existing._id);
      return null;
    }

    if (UPSERT_ACTIONS.has(action)) {
      let forgejoUpdatedAt = Date.parse(pr.updated_at);
      if (Number.isNaN(forgejoUpdatedAt)) {
        console.warn(
          `Forgejo PR ${org}/${repoName}#${pr.number} has unparseable updated_at: ${pr.updated_at}`,
        );
        forgejoUpdatedAt = Date.now();
      }
      const now = Date.now();
      const row = {
        org,
        repo: repoName,
        number: pr.number,
        title: pr.title,
        htmlUrl: pr.html_url,
        forgejoUpdatedAt,
        syncedAt: now,
      };
      if (existing) {
        await ctx.db.patch(existing._id, row);
      } else {
        await ctx.db.insert("pullRequests", row);
      }
      return null;
    }

    console.log(
      `Forgejo pull_request webhook: ignoring action "${action}" for ${org}/${repoName}#${pr.number}`,
    );
    return null;
  },
});

type PrPayload = {
  number: number;
  title: string;
  html_url: string;
  updated_at: string;
};

type RepoPayload = {
  name: string;
  owner: { username: string };
};

function isPrPayload(x: unknown): x is PrPayload {
  if (!x || typeof x !== "object") return false;
  const o = x as Record<string, unknown>;
  return (
    typeof o.number === "number" &&
    typeof o.title === "string" &&
    typeof o.html_url === "string" &&
    typeof o.updated_at === "string"
  );
}

function isRepoPayload(x: unknown): x is RepoPayload {
  if (!x || typeof x !== "object") return false;
  const o = x as Record<string, unknown>;
  if (typeof o.name !== "string") return false;
  const owner = o.owner as Record<string, unknown> | undefined;
  return !!owner && typeof owner.username === "string";
}

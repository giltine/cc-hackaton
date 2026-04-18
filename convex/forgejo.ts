"use node";

import { ConvexError, v } from "convex/values";
import { action } from "./_generated/server";
import { authComponent } from "./auth";

// Archived repos are filtered out by listOrgRepos, so this summary
// intentionally omits an `archived` field — every repo here is active.
export type ForgejoRepoSummary = {
  name: string;
  fullName: string;
  description: string;
  private: boolean;
};

export const listOrgRepos = action({
  args: { org: v.string() },
  handler: async (_ctx, { org }): Promise<ForgejoRepoSummary[]> => {
    const baseUrl = process.env.FORGEJO_URL;
    const token = process.env.FORGEJO_TOKEN;
    if (!baseUrl || !token) {
      throw new Error(
        "FORGEJO_URL and FORGEJO_TOKEN must be set in Convex env vars",
      );
    }

    const results: ForgejoRepoSummary[] = [];
    let page = 1;
    const limit = 50;
    const maxPages = 20;

    // Paginate until Forgejo returns fewer than `limit` rows
    while (true) {
      const url = new URL(`${baseUrl}/api/v1/orgs/${org}/repos`);
      url.searchParams.set("limit", String(limit));
      url.searchParams.set("page", String(page));

      const res = await fetch(url.toString(), {
        headers: {
          Authorization: `token ${token}`,
          Accept: "application/json",
        },
      });

      if (!res.ok) {
        throw new Error(
          `Forgejo /orgs/${org}/repos failed: ${res.status} ${res.statusText}`,
        );
      }

      const batch = (await res.json()) as Array<{
        name: string;
        full_name: string;
        description: string | null;
        archived: boolean;
        private: boolean;
      }>;

      for (const r of batch) {
        if (r.archived) continue;
        results.push({
          name: r.name,
          fullName: r.full_name,
          description: r.description ?? "",
          private: r.private,
        });
      }

      if (batch.length < limit) break;
      page++;
      if (page > maxPages) {
        throw new Error(
          `Forgejo /orgs/${org}/repos pagination exceeded safety cap ` +
            `of ${maxPages} pages (${maxPages * limit} repos). ` +
            `Raise maxPages in listOrgRepos if this is expected.`,
        );
      }
    }

    return results.sort((a, b) => a.name.localeCompare(b.name));
  },
});

export type ForgejoPullRequestSummary = {
  number: number;
  title: string;
  htmlUrl: string;
  updatedAt: number;
};

export const listOpenPullRequests = action({
  args: { org: v.string(), repo: v.string() },
  handler: async (
    ctx,
    { org, repo },
  ): Promise<ForgejoPullRequestSummary[]> => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) {
      throw new ConvexError({ code: "UNAUTHENTICATED" });
    }

    const baseUrl = process.env.FORGEJO_URL;
    const token = process.env.FORGEJO_TOKEN;
    if (!baseUrl || !token) {
      throw new Error(
        "FORGEJO_URL and FORGEJO_TOKEN must be set in Convex env vars",
      );
    }

    const results: ForgejoPullRequestSummary[] = [];
    let page = 1;
    const limit = 50;
    const maxPages = 20;

    // Paginate until Forgejo returns fewer than `limit` rows
    while (true) {
      const url = new URL(`${baseUrl}/api/v1/repos/${org}/${repo}/pulls`);
      url.searchParams.set("state", "open");
      url.searchParams.set("limit", String(limit));
      url.searchParams.set("page", String(page));
      url.searchParams.set("sort", "recentupdate");

      const res = await fetch(url.toString(), {
        headers: {
          Authorization: `token ${token}`,
          Accept: "application/json",
        },
      });

      if (!res.ok) {
        throw new Error(
          `Forgejo /repos/${org}/${repo}/pulls failed: ${res.status} ${res.statusText}`,
        );
      }

      const batch = (await res.json()) as Array<{
        number: number;
        title: string;
        html_url: string;
        updated_at: string;
        state: string;
      }>;

      for (const pr of batch) {
        if (pr.state !== "open") continue;
        let updatedAt = Date.parse(pr.updated_at);
        if (Number.isNaN(updatedAt)) {
          console.warn(
            `Forgejo PR ${org}/${repo}#${pr.number} has unparseable updated_at: ${pr.updated_at}`,
          );
          updatedAt = Date.now();
        }
        results.push({
          number: pr.number,
          title: pr.title,
          htmlUrl: pr.html_url,
          updatedAt,
        });
      }

      if (batch.length < limit) break;
      page++;
      if (page > maxPages) {
        throw new Error(
          `Forgejo /repos/${org}/${repo}/pulls pagination exceeded safety cap ` +
            `of ${maxPages} pages (${maxPages * limit} PRs). ` +
            `Raise maxPages in listOpenPullRequests if this is expected.`,
        );
      }
    }

    return results.sort((a, b) => b.updatedAt - a.updatedAt);
  },
});

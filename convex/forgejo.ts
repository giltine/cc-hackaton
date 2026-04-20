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
        throw new Error(await forgejoErrorMessage(`/orgs/${org}/repos`, res));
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

const repoKey = (org: string, repo: string) => `${org}/${repo}`;

// Forgejo returns JSON error bodies like { message, url } on 4xx/5xx.
// Surface that body in thrown errors so prod failures don't require a
// round-trip to inspect the response. Truncated to keep logs bounded.
const MAX_ERROR_BODY_CHARS = 500;
async function forgejoErrorMessage(
  endpoint: string,
  res: Response,
): Promise<string> {
  const base = `Forgejo ${endpoint} failed: ${res.status} ${res.statusText}`;
  let body = "";
  try {
    const trimmed = (await res.text()).trim();
    body =
      trimmed.length > MAX_ERROR_BODY_CHARS
        ? `${trimmed.slice(0, MAX_ERROR_BODY_CHARS)}…`
        : trimmed;
  } catch {
    // body unreadable — fall through with empty body
  }
  return body ? `${base} — ${body}` : base;
}

async function fetchOpenPullRequests(
  baseUrl: string,
  token: string,
  org: string,
  repo: string,
): Promise<ForgejoPullRequestSummary[]> {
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
        await forgejoErrorMessage(`/repos/${org}/${repo}/pulls`, res),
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
          `Raise maxPages in fetchOpenPullRequests if this is expected.`,
      );
    }
  }

  return results.sort((a, b) => b.updatedAt - a.updatedAt);
}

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

    return fetchOpenPullRequests(baseUrl, token, org, repo);
  },
});

export type ForgejoIssueSummary = {
  number: number;
  title: string;
  labels: Array<{ name: string; color: string }>;
};

export const listOpenIssues = action({
  args: { org: v.string(), repo: v.string() },
  handler: async (ctx, { org, repo }): Promise<ForgejoIssueSummary[]> => {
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

    const results: ForgejoIssueSummary[] = [];
    let page = 1;
    const limit = 50;
    const maxPages = 20;

    // Paginate until Forgejo returns fewer than `limit` rows
    while (true) {
      const url = new URL(`${baseUrl}/api/v1/repos/${org}/${repo}/issues`);
      url.searchParams.set("state", "open");
      url.searchParams.set("type", "issues");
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
          await forgejoErrorMessage(`/repos/${org}/${repo}/issues`, res),
        );
      }

      const batch = (await res.json()) as Array<{
        number: number;
        title: string;
        state: string;
        pull_request: unknown;
        labels: Array<{ name: string; color: string }> | null;
      }>;

      for (const issue of batch) {
        if (issue.state !== "open") continue;
        // Defense-in-depth: type=issues should exclude PRs, but double-check.
        if (issue.pull_request != null) continue;
        results.push({
          number: issue.number,
          title: issue.title,
          labels: (issue.labels ?? []).map((l) => ({
            name: l.name,
            color: l.color,
          })),
        });
      }

      if (batch.length < limit) break;
      page++;
      if (page > maxPages) {
        throw new Error(
          `Forgejo /repos/${org}/${repo}/issues pagination exceeded safety cap ` +
            `of ${maxPages} pages (${maxPages * limit} issues). ` +
            `Raise maxPages in listOpenIssues if this is expected.`,
        );
      }
    }

    return results.sort((a, b) => a.number - b.number);
  },
});

// Batched variant: fetches PRs for multiple repos in a single call.
// Returns a map keyed by `org/repo` so callers can look up PRs per project
// without firing one action per ProjectCard on the org page.
export const listOpenPullRequestsForRepos = action({
  args: {
    repos: v.array(v.object({ org: v.string(), repo: v.string() })),
  },
  handler: async (
    ctx,
    { repos },
  ): Promise<Record<string, ForgejoPullRequestSummary[]>> => {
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

    // Dedupe: multiple projects can point at the same repo
    const unique = new Map<string, { org: string; repo: string }>();
    for (const r of repos) {
      unique.set(repoKey(r.org, r.repo), r);
    }

    // Use allSettled so one bad repo (4xx/5xx) doesn't black out the PR list
    // for every other project on the org page. Failed repos are logged and
    // returned as empty arrays.
    const uniqueRepos = Array.from(unique.values());
    const settled = await Promise.allSettled(
      uniqueRepos.map(({ org, repo }) =>
        fetchOpenPullRequests(baseUrl, token, org, repo),
      ),
    );

    const entries = uniqueRepos.map(
      ({ org, repo }, i): [string, ForgejoPullRequestSummary[]] => {
        const result = settled[i];
        if (result.status === "fulfilled") {
          return [repoKey(org, repo), result.value];
        }
        console.error(
          `Failed to fetch PRs for ${repoKey(org, repo)}:`,
          result.reason,
        );
        return [repoKey(org, repo), []];
      },
    );

    return Object.fromEntries(entries);
  },
});

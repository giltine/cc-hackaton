"use node";

import { v } from "convex/values";
import { action } from "./_generated/server";
import { forgejoErrorMessage } from "./forgejoApi";
import { assertOrgMember } from "./orgMembership";

// Archived repos are filtered out by listOrgRepos, so this summary
// intentionally omits an `archived` field — every repo here is active.
export type ForgejoRepoSummary = {
  name: string;
  fullName: string;
  description: string;
  private: boolean;
};

export const listOrgRepos = action({
  args: {
    org: v.union(
      v.literal("giltine"),
      v.literal("kmn"),
      v.literal("ardi"),
      v.literal("zoo"),
    ),
  },
  handler: async (ctx, { org }): Promise<ForgejoRepoSummary[]> => {
    await assertOrgMember(ctx, org);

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

export type ForgejoIssueSummary = {
  number: number;
  title: string;
  labels: Array<{ name: string; color: string }>;
};

export const listOpenIssues = action({
  args: {
    org: v.union(
      v.literal("giltine"),
      v.literal("kmn"),
      v.literal("ardi"),
      v.literal("zoo"),
    ),
    repo: v.string(),
  },
  handler: async (ctx, { org, repo }): Promise<ForgejoIssueSummary[]> => {
    await assertOrgMember(ctx, org);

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

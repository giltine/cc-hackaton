"use node";

import { v } from "convex/values";
import { action } from "./_generated/server";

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

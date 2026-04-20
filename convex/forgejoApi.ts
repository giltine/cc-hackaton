/**
 * Shared Forgejo REST helpers. Kept in a non-`"use node";` file so both
 * node-only actions (`convex/forgejo.ts`) and V8-runtime actions
 * (`convex/pullRequests.ts` backfill) can import them.
 *
 * Nothing here depends on Node APIs — it's just `fetch` + `URL` + JSON.
 */

export type ForgejoPullRequestSummary = {
  number: number;
  title: string;
  htmlUrl: string;
  updatedAt: number;
};

// Forgejo returns JSON error bodies like { message, url } on 4xx/5xx.
// Surface that body in thrown errors so prod failures don't require a
// round-trip to inspect the response. Truncated to keep logs bounded.
const MAX_ERROR_BODY_CHARS = 500;

export async function forgejoErrorMessage(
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

export async function fetchOpenPullRequests(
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

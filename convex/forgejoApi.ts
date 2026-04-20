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

// One-shot guard for the admin-scope diagnostic below. Module-level
// state lives for the lifetime of a Convex function instance, which is
// enough to avoid log spam on a hot path without needing a DB row.
let loggedMissingEmailScope = false;

/**
 * Look up a Forgejo user's login name by email.
 *
 * ⚠️ Requires an **admin-scoped** `FORGEJO_TOKEN`. Forgejo's
 * `/users/search` response only includes `email` fields when the
 * caller is a site admin. A non-admin token returns results without
 * emails, the filter below never matches, and every caller of
 * `assertOrgMember` ends up with `NOT_ORG_MEMBER` — effectively
 * locking out the entire user base. See README "Forgejo integration"
 * for token scope setup.
 *
 * Filters to an exact (case-insensitive) email match so a fuzzy search
 * hit on another user's name doesn't accidentally resolve. Returns
 * `null` when no Forgejo account matches — the caller should treat
 * that as "not an org member" rather than an error, since users who
 * never signed in to Forgejo won't have an account.
 */
export async function fetchForgejoUsernameByEmail(
  baseUrl: string,
  token: string,
  email: string,
): Promise<string | null> {
  const url = new URL(`${baseUrl}/api/v1/users/search`);
  url.searchParams.set("q", email);
  url.searchParams.set("limit", "50");

  const res = await fetch(url.toString(), {
    headers: {
      Authorization: `token ${token}`,
      Accept: "application/json",
    },
  });

  if (!res.ok) {
    throw new Error(await forgejoErrorMessage(`/users/search`, res));
  }

  const body = (await res.json()) as {
    data: Array<{ login: string; email?: string | null }>;
  };

  // Heuristic admin-scope diagnostic: a non-admin token receives results
  // with the `email` field omitted entirely (`undefined`), whereas an
  // admin token sees `email: null` for users with no email set. Require
  // multiple hits all missing the field to reduce false positives from
  // narrow `q` matches against system/bot accounts. Log once so the root
  // cause surfaces instead of every caller silently degrading to
  // NOT_ORG_MEMBER.
  if (
    !loggedMissingEmailScope &&
    body.data.length >= 2 &&
    body.data.every((u) => u.email === undefined)
  ) {
    loggedMissingEmailScope = true;
    console.error(
      "Forgejo /users/search returned results with no `email` fields — " +
        "FORGEJO_TOKEN likely lacks admin scope (or, less likely, every " +
        "matched user has no email set). Email-based user resolution " +
        "cannot succeed until the token is regenerated as a site-admin " +
        "token. See README 'Forgejo integration'.",
    );
  }

  const target = email.toLowerCase();
  const match = body.data.find(
    (u) => typeof u.email === "string" && u.email.toLowerCase() === target,
  );
  return match?.login ?? null;
}

/**
 * Check whether `username` is a member of Forgejo org `org`. With an
 * admin-scoped token, Forgejo returns 204 for members and 404 for
 * non-members. Any other status is an unexpected failure and bubbles
 * up — callers should treat it as a server error, not a denial.
 *
 * `redirect: "manual"` keeps fetch from silently turning a 302 into a
 * 200 on redirect targets we don't want to follow; with an admin
 * token, 302s shouldn't occur in practice.
 */
export async function isForgejoOrgMember(
  baseUrl: string,
  token: string,
  org: string,
  username: string,
): Promise<boolean> {
  const res = await fetch(
    `${baseUrl}/api/v1/orgs/${encodeURIComponent(org)}/members/${encodeURIComponent(username)}`,
    {
      headers: {
        Authorization: `token ${token}`,
        Accept: "application/json",
      },
      redirect: "manual",
    },
  );

  if (res.status === 204) return true;
  if (res.status === 404) return false;

  throw new Error(
    await forgejoErrorMessage(`/orgs/${org}/members/${username}`, res),
  );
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

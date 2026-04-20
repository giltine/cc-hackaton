/**
 * Org-membership gate for client-callable actions. Resolves the
 * caller's Forgejo login from their session email, then checks
 * `/orgs/{org}/members/{username}`.
 *
 * Queries (e.g. `pullRequests:listByOrgRepo`) stay authentication-only
 * — query contexts can't call out to Forgejo, and gating them would
 * require caching membership in a Convex table. Deferred until the
 * bookkeeping is worth it.
 */

import { ConvexError } from "convex/values";
import type { ActionCtx } from "./_generated/server";
import { authComponent } from "./auth";
import {
  fetchForgejoUsernameByEmail,
  isForgejoOrgMember,
} from "./forgejoApi";

/**
 * Throw unless the authenticated caller is a member of Forgejo `org`.
 *
 * Error codes:
 *   - `UNAUTHENTICATED` — no session.
 *   - `CONFIG_MISSING` — Forgejo creds not set in Convex env.
 *   - `NOT_ORG_MEMBER` — session is valid but the caller either has no
 *     Forgejo account matching their email, or isn't in `org`. The two
 *     cases collapse into one code intentionally — leaking which one
 *     it was would reveal whether a given email has a Forgejo account.
 */
export async function assertOrgMember(
  ctx: ActionCtx,
  org: string,
): Promise<void> {
  const user = await authComponent.safeGetAuthUser(ctx);
  if (!user) {
    throw new ConvexError({ code: "UNAUTHENTICATED" });
  }

  const baseUrl = process.env.FORGEJO_URL;
  const token = process.env.FORGEJO_TOKEN;
  if (!baseUrl || !token) {
    throw new ConvexError({ code: "CONFIG_MISSING" });
  }

  const username = await fetchForgejoUsernameByEmail(
    baseUrl,
    token,
    user.email,
  );
  if (!username) {
    throw new ConvexError({ code: "NOT_ORG_MEMBER", org });
  }

  const member = await isForgejoOrgMember(baseUrl, token, org, username);
  if (!member) {
    throw new ConvexError({ code: "NOT_ORG_MEMBER", org });
  }
}

### NextJS + Convex + Better auth app template

## Forgejo integration

Org-scoped actions (`listOrgRepos`, `listOpenIssues`, `reconcileOrg`,
etc.) gate access through `assertOrgMember`, which resolves the
caller's Forgejo username from their session email via
`/api/v1/users/search`.

**`FORGEJO_TOKEN` must be an admin-scoped (site admin) token.**
Forgejo only includes user `email` fields in the search response when
the requester is a site admin. A non-admin token returns results
without emails, email-based user resolution always fails, and every
org-gated action returns `NOT_ORG_MEMBER` — effectively locking out
the entire user base.

To create the token:

1. Sign in to Forgejo as a site admin.
2. Go to `Settings → Applications → Generate New Token`.
3. Grant the token the scopes needed to read users, orgs, repos,
   issues, and pull requests (at minimum `read:admin`, `read:user`,
   `read:organization`, `read:repository`, `read:issue`).
4. Set it on the Convex deployment: `bunx convex env set FORGEJO_TOKEN=<token>`.

If you see `NOT_ORG_MEMBER` for users you expect to have access, check
the Convex logs for the one-shot warning emitted by
`fetchForgejoUsernameByEmail` — it surfaces a mis-scoped token.

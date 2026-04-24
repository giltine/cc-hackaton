# stampas → cc HTTP API

Design spec for replacing the public-mutation call surface between stampas and
cc with authenticated HTTP routes backed by `internalMutation` /
`internalQuery`. Implements the security fix described in giltine/cc#23.

This document is opinionated and converged. Where alternatives were considered,
the chosen path is stated and the alternative noted in a sentence. If the design
is later revised, update this doc — it is meant to have one answer per question
at a time.

## Scope

Replaces every call stampas currently makes against `https://backend.giltine.cc`
via `/api/query` and `/api/mutation`. Out of scope: see Section 6.

## Recon results that shaped this design

Three points discovered during recon (see issue #23 recon comment for full
output) that the original issue body did not pre-suppose:

1. **The httpRouter routes do not live on `backend.giltine.cc`.** Convex
   self-hosted serves httpRouter routes on a separate **Site URL**, configured
   in `cc/.env.local` as `NEXT_PUBLIC_CONVEX_SITE_URL=https://actions.giltine.cc`.
   `backend.giltine.cc` only serves the system endpoints (`/api/query`,
   `/api/mutation`, `/api/action`). All new routes in this design live under
   `https://actions.giltine.cc`, and stampas's config must point there.

2. **No internal cc-side caller currently imports `batchRuns` or `runLogs`.**
   Frontend uses only `api.auth.getKeycloakIdToken`. `convex/crons.ts` is empty.
   No other Convex module does `runQuery`/`runMutation` against these. The
   migration from `mutation()` → `internalMutation()` is therefore mechanical:
   change the export, re-run codegen, done. No call-site updates required.

3. **Stampas has no `Action()` calls.** Only queries and mutations. The
   `/api/stampas/*` route catalog covers the full surface; the Go client can
   drop `Action()` support entirely.

## Section 1 — Authentication

### Header

```
X-CC-Secret: <secret>
```

Chosen over `Authorization: Bearer <secret>` to keep this scheme visibly
distinct from Better Auth's user-session bearer tokens (which also live on
`actions.giltine.cc`) and to mirror the convention in
`issue-process-giltine.md`'s reference to `kmn-msrv`. Constant-time compared
against the env var; mismatch returns `401 {"error":"unauthorized"}`. Missing
header is treated identically to a wrong header — no leaking that the header
name exists.

### Secret storage

| Side | Where | How set |
|------|-------|---------|
| cc (Convex) | env var `STAMPAS_API_SECRET` | `bunx convex env set STAMPAS_API_SECRET <value>` |
| stampas (host) | file at path in `convex.api_secret_file` | written manually, mode `0600` |

Default path: `~/.config/stampas/cc-api-secret`. Generated via
`openssl rand -base64 32` (≈43 chars, URL-safe-ish) on first install.

The same `STAMPAS_API_SECRET` is reused symmetrically for the cc → stampas
direction (the `/notify` kick webhook — see Section 7). The `X-CC-Secret`
header and its value are identical in both directions, so a single rotation
covers both channels.

### cc → workers `/notify` webhook env vars

| Env var | Purpose |
|---------|---------|
| `WEBHOOK_URLS` | Comma-separated list of worker `/notify` URLs. Each entry is POSTed in parallel on every enqueue. Example: `https://stampas-pi.<tailnet-name>.ts.net/notify,https://presas.giltine.cc/notify`. Whitespace around commas is trimmed; empty entries are ignored. |
| `STAMPAS_API_SECRET` | Single shared secret for all workers (same value used for worker → cc auth). Sent via `X-CC-Secret` on every outgoing kick. |

Both are read by `internal.stampas.webhook.kick`. When the list is empty or
the secret is unset, the action is a no-op — safe to deploy before any
worker-side endpoint is live.

> **Breaking change:** `WEBHOOK_URLS` replaces the prior single-URL
> `STAMPAS_WEBHOOK_URL`. The old var is ignored — operators must set
> `WEBHOOK_URLS` after deploying this change, or kicks silently become
> no-ops and workers fall back to their poll loops.

### Rotation

1. Generate new secret.
2. `bunx convex env set STAMPAS_API_SECRET <new>` against the cc deployment.
3. Update the file on the stampas host.
4. Restart stampas (`systemctl restart stampas` or equivalent).

In-flight runs that issue an HTTP call between steps 2 and 4 will fail with
401, and stampas will surface the error through its normal failure path
(`batchRuns:complete` with `state: failed` — except that call itself will
also 401, so the run silently dies until the operator notices). **Acceptable.**
We rotate during planned windows. A graceful dual-secret window is explicitly
out of scope for v1; if it becomes necessary we'll add a `STAMPAS_API_SECRET_OLD`
env var that the validator also accepts during a rotation grace period.

### Validation pattern

Every route's first action is identical:

```ts
function requireSecret(req: Request): Response | null {
  const presented = req.headers.get("X-CC-Secret") ?? "";
  const expected = process.env.STAMPAS_API_SECRET ?? "";
  if (expected === "" || !timingSafeEqual(presented, expected)) {
    return new Response(JSON.stringify({ error: "unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }
  return null;
}
```

Wrapped in a small `withStampasAuth(handler)` helper in
`convex/stampas/auth.ts` so each route is a one-line `httpAction`.
`timingSafeEqual` is implemented locally (Convex's runtime exposes the Web
Crypto API but not Node's `crypto.timingSafeEqual` directly; a 20-line
constant-time string compare is fine).

## Section 2 — Route catalog

All routes are `POST`, all bodies are JSON. All routes return:

- `200 application/json` on success
- `400 {"error":"validation","details":...}` on invalid arguments (shape from
  the internal function's `v.object` validator)
- `401 {"error":"unauthorized"}` on missing/wrong secret
- `404 {"error":"not_found"}` is reserved — no current route emits it. The
  only 404s a client sees come from the HTTP layer itself (unknown route
  path). **Do not treat `404` as "id not found".**
- `500 {"error":"internal","message":...}` for uncaught exceptions

### "Id not found" convention: null on 200, never 404

Every route that looks up a row by id returns `200` with a `null` value in
the result envelope when the id does not resolve — not a `404`. This mirrors
the underlying `internalQuery`/`internalMutation`, which returns `null`
rather than throwing. It also keeps "row missing" distinct from "route
missing" on the wire: a genuine `404` means the client hit a path that isn't
registered (typo, version skew, wrong base URL).

Current null-on-200 routes:

- `projects/get-by-id` → `{ "project": ... | null }`
- `environments/get-by-id` → `{ "environment": ... | null }`
- `batch-runs/claim` → `{ "claimed": ... | null }` (returns null both when
  the id does not resolve and when the row is no longer pending — the wire
  shape is identical to the id-not-found case, but the semantics may also
  be "someone else got there first")

Client implementations must destructure the envelope and branch on `null`
explicitly. Do not conflate "HTTP 200 with null body field" with "HTTP 404"
— they mean different things and should be surfaced to the caller
differently (expected missing data vs. deploy/config error).

Route base: `https://actions.giltine.cc/api/stampas/`.

### Queries

#### `POST /api/stampas/projects/get-by-id`
Delegates to: `internal.stampas.projectsGetById`.
```json
// request
{ "id": "j97c..." }
// response 200
{ "project": { "_id": "j97c...", "org": "ardi", "repo": "ardi-crm", ... } | null }
```

#### `POST /api/stampas/batch-runs/list-pending`
Delegates to: `internal.stampas.batchRunsListPending`.

Optional `excludeKinds` filters rows matching any listed `kind` out
server-side before `limit` is applied, so the caller still receives up
to `limit` matching rows. Omitting the field (or passing `[]`) is
equivalent to no filter. Intended for callers like stampas that skip
`"deploy"` rows owned by presas without risking starvation when a
cluster of excluded rows sits at the head of the queue.

```json
// request
{ "limit": 10 }
// request (filter out deploys)
{ "limit": 5, "excludeKinds": ["deploy"] }
// response 200
{ "runs": [ { ...batchRun }, ... ] }
```

#### `POST /api/stampas/batch-runs/list-stuck-for-executor`
Delegates to: `internal.stampas.batchRunsListStuckForExecutor`.
```json
// request
{ "executorId": "host-1234" }
// response 200
{ "runs": [ { ...batchRun }, ... ] }
```

#### `POST /api/stampas/notifications/list-undelivered`
Delegates to: `internal.stampas.notificationsListUndelivered`.

`limit` bounds the number of unread-notification rows read from Convex
before the server-side filter drops ones already delivered to this
`channel`. Because the filter runs after `.take(limit)`, a caller may get
fewer than `limit` undelivered rows back — if many unread notifications
are piled up for *other* channels, over-request or iterate.

```json
// request
{ "channel": "telegram", "limit": 50 }
// response 200
{ "notifications": [ { ...notification }, ... ] }
```

### Mutations

#### `POST /api/stampas/projects/ensure-by-org-repo`
Delegates to: `internal.stampas.projectsEnsureByOrgRepo`.
```json
// request
{ "org": "ardi", "repo": "ardi-crm" }
// response 200
{ "id": "j97c..." }
```

#### `POST /api/stampas/telegram-identities/ensure`
Delegates to: `internal.stampas.telegramIdentitiesEnsure`.

Resolves (or creates) the better-auth user corresponding to a Telegram
chat. Returns the better-auth `user._id` as a string — note that this is
_not_ a `v.id(...)` into the main app's schema, because better-auth's
tables live in a separate Convex component namespace.

```json
// request
{ "telegramChatId": 123456789, "displayName": "Ignas" }
// response 200
{ "id": "<better-auth user._id string>" }
```

#### `POST /api/stampas/batch-runs/enqueue`
Delegates to: `internal.stampas.batchRunsEnqueue`.
```json
// request
{
  "projectId": "j97c...",
  "kind": "run",
  "params": { "issues": [42], "branch": "main" },
  "requestedBy": "j8a2...",
  "requestedFrom": "telegram"
}
// response 200
{ "id": "j5d1..." }
```

#### `POST /api/stampas/batch-runs/halt`
Delegates to: `internal.stampas.batchRunsHalt`.
```json
// request
{ "projectId": "j97c...", "reason": "user requested /discard" }
// response 200
{ "halted": 3 }
```

#### `POST /api/stampas/batch-runs/claim`
Delegates to: `internal.stampas.batchRunsClaim`.
```json
// request
{ "id": "j5d1...", "executorId": "host-1234" }
// response 200
{ "claimed": { ...batchRun } | null }
```

#### `POST /api/stampas/batch-runs/mark-running`
Delegates to: `internal.stampas.batchRunsMarkRunning`.
```json
// request
{ "id": "j5d1..." }
// response 200
{ "ok": true }
```

#### `POST /api/stampas/batch-runs/complete`
Delegates to: `internal.stampas.batchRunsComplete`.
```json
// request
{
  "id": "j5d1...",
  "state": "completed",
  "vairasExitCode": 0,
  "branchName": "feat/issue-42",
  "prNumber": 17
}
// response 200
{ "ok": true }
```

#### `POST /api/stampas/run-logs/append`
Delegates to: `internal.stampas.runLogsAppend`.
```json
// request
{ "batchRunId": "j5d1...", "chunk": "stdout text...", "seq": 42 }
// response 200
{ "ok": true }
```

#### `POST /api/stampas/notifications/mark-delivered`
Delegates to: `internal.stampas.notificationsMarkDelivered`.
```json
// request
{ "id": "j9a2...", "channel": "telegram" }
// response 200
{ "ok": true }
```

### Health

#### `POST /api/stampas/ping`
Delegates to: nothing. Returns immediately after the secret check.
```json
// response 200
{ "ok": true }
```

Used during deploy to verify the secret round-trip without touching real data.

## Section 3 — cc-side implementation outline

### File layout

```
convex/
  http.ts                # registers Better Auth routes + new stampas routes
  stampas/
    auth.ts              # withStampasAuth() helper + timingSafeEqual()
    routes.ts            # the httpAction handlers, registered onto the router
    internal.ts          # the internalMutation/internalQuery functions
                         # (one per route — names mirror the route paths,
                         # e.g. batchRunsClaim, runLogsAppend)
  batchRuns.ts           # DELETED — bodies moved into stampas/internal.ts
  runLogs.ts             # DELETED — body moved into stampas/internal.ts
  projects.ts            # `ensureByOrgRepo` and `getById` moved into
                         # stampas/internal.ts; if `getByOrgRepo` is still
                         # unused, delete it; otherwise keep as `query()`
                         # (frontend will eventually need it)
  users.ts               # DELETED — legacy `users` table eliminated in
                         # giltine/cc#25; see `telegramIdentitiesEnsure`
                         # in stampas/internal.ts for the replacement.
```

Rationale for moving the function bodies into `convex/stampas/internal.ts`
rather than just changing `mutation` → `internalMutation` in place: keeping
the stampas-only logic in one directory makes "what surface does stampas
have?" answerable by `ls convex/stampas/` and makes future audits easier.
The function bodies themselves are mostly unchanged.

Alternative considered: keep `batchRuns.ts`/`runLogs.ts` and just convert
exports to `internalMutation`. Rejected because `projects.ts` (and other
future per-entity files) will keep additional non-stampas exports as the
frontend grows, and mixing
internal-stampas-only with public-frontend functions in the same file makes
the auth boundary fuzzy. Co-locating internal-stampas exports under
`convex/stampas/` keeps the boundary obvious.

### Internal function signatures

Mirror the existing function bodies 1:1 — same args, same return values, same
business logic. Only the export keyword changes (`mutation` →
`internalMutation`, `query` → `internalQuery`) and the file location.

Naming convention in `convex/stampas/internal.ts`: `<module><Operation>` —
`batchRunsClaim`, `runLogsAppend`, etc. Flat namespace, easy to grep, matches
the route catalog.

### HTTP route handler shape

```ts
// convex/stampas/routes.ts
import { httpAction } from "../_generated/server";
import { internal } from "../_generated/api";
import { withStampasAuth } from "./auth";

export const claim = httpAction(async (ctx, req) => {
  const auth = withStampasAuth(req);
  if (auth) return auth;
  const args = await req.json();
  const claimed = await ctx.runMutation(internal.stampas.internal.batchRunsClaim, args);
  return Response.json({ claimed });
});
```

### Validation strategy

**Delegate validation to the internal function's `v.object(...)` validator.**
The HTTP handler does not re-validate. If args are wrong, the internal
mutation throws a Convex validator error; the route catches it and returns
`400 {"error":"validation","details":<message>}`.

Trade-off: error messages are Convex-shaped, not custom-shaped. We accept that
— stampas is the only consumer and a Convex validator error is debuggable
enough. The alternative (re-validating in the route with hand-written
schemas) would double the surface area of "what fields does this route
accept" and let the two definitions drift.

### Router registration

```ts
// convex/http.ts
import { httpRouter } from "convex/server";
import { authComponent, createAuth } from "./auth";
import * as stampas from "./stampas/routes";

const http = httpRouter();
authComponent.registerRoutes(http, createAuth);

const stampasRoutes: Array<[string, typeof stampas.claim]> = [
  ["/api/stampas/ping",                          stampas.ping],
  ["/api/stampas/projects/get-by-id",            stampas.projectsGetById],
  ["/api/stampas/projects/ensure-by-org-repo",   stampas.projectsEnsureByOrgRepo],
  ["/api/stampas/telegram-identities/ensure",    stampas.telegramIdentitiesEnsure],
  ["/api/stampas/batch-runs/list-pending",       stampas.batchRunsListPending],
  ["/api/stampas/batch-runs/list-stuck-for-executor", stampas.batchRunsListStuckForExecutor],
  ["/api/stampas/batch-runs/claim",              stampas.batchRunsClaim],
  ["/api/stampas/batch-runs/mark-running",       stampas.batchRunsMarkRunning],
  ["/api/stampas/batch-runs/complete",           stampas.batchRunsComplete],
  ["/api/stampas/batch-runs/enqueue",            stampas.batchRunsEnqueue],
  ["/api/stampas/batch-runs/halt",               stampas.batchRunsHalt],
  ["/api/stampas/run-logs/append",               stampas.runLogsAppend],
];
for (const [path, handler] of stampasRoutes) {
  http.route({ path, method: "POST", handler });
}

export default http;
```

## Section 4 — stampas-side implementation outline

### Rebuild, don't extend

`internal/convex/client.go` is rebuilt as `internal/cc/client.go` (rename
package to make the boundary obvious — it's not a generic Convex client
anymore, it's a typed cc API client). The current `Query`/`Mutation`/`Action`
methods are deleted; they're replaced by typed wrappers below.

Alternative considered: keep the Convex client and add HTTP-route methods
alongside. Rejected because every call site would need to choose between two
APIs and there's nothing stopping a future caller from accidentally using
`/api/query` against a function that's now internal (which would 404 or 401).
The rebuild forces a compile error at every call site, guaranteeing coverage.

### Typed wrapper shape

```go
// internal/cc/client.go
package cc

type Client struct {
  baseURL    string  // e.g. "https://actions.giltine.cc"
  secret     string  // loaded from convex.api_secret_file
  httpClient *http.Client
}

// One method per route. Args/return types are Go structs that
// match the JSON shapes in Section 2.

func (c *Client) Ping(ctx context.Context) error
func (c *Client) ProjectsGetById(ctx context.Context, id string) (*Project, error)
func (c *Client) ProjectsEnsureByOrgRepo(ctx context.Context, org, repo string) (string, error)
func (c *Client) UsersEnsureByTelegramChatId(ctx context.Context, chatID int64, displayName string) (string, error)
func (c *Client) BatchRunsListPending(ctx context.Context, limit int) ([]BatchRun, error)
func (c *Client) BatchRunsListStuckForExecutor(ctx context.Context, executorID string) ([]BatchRun, error)
func (c *Client) BatchRunsClaim(ctx context.Context, id, executorID string) (*BatchRun, error)
func (c *Client) BatchRunsMarkRunning(ctx context.Context, id string) error
func (c *Client) BatchRunsComplete(ctx context.Context, args BatchRunsCompleteArgs) error
func (c *Client) BatchRunsEnqueue(ctx context.Context, args BatchRunsEnqueueArgs) (string, error)
func (c *Client) BatchRunsHalt(ctx context.Context, projectID, reason string) (int, error)
func (c *Client) RunLogsAppend(ctx context.Context, batchRunID, chunk string, seq int64) error
```

A single private `post[Req, Resp](ctx, path, req)` generic does the
serialization, header injection, status-code handling, and error decoding.
That's the only place the HTTP machinery lives.

### Config migration

`config.go` (struct `ConvexConfig`):

```go
// Before
type ConvexConfig struct {
  URL          string `yaml:"url"`            // backend.giltine.cc
  AdminKeyFile string `yaml:"admin_key_file"` // unused for auth, sent ceremonially
}

// After
type ConvexConfig struct {
  APIURL        string `yaml:"api_url"`         // actions.giltine.cc — Convex Site URL
  APISecretFile string `yaml:"api_secret_file"` // path to file containing STAMPAS_API_SECRET
}
```

Renaming the struct (`ConvexConfig` → `CCConfig`) and the YAML key
(`convex` → `cc`) is tempting but rejected: every config file deployment-wide
would need a coordinated rename, and the YAML key reflects "what cluster am
I talking to" more than "what protocol I'm using." Keep the `convex:` key.
The struct is `ConvexConfig` for parity with the YAML.

`main.go` validation updates from:
```go
if cfg.Convex.URL == "" || cfg.Convex.AdminKeyFile == "" {
  log.Fatalf(...)
}
```
to:
```go
if cfg.Convex.APIURL == "" || cfg.Convex.APISecretFile == "" {
  log.Fatalf("config: convex.api_url and convex.api_secret_file are required")
}
```

### Call site migration

Every `cx.Query(...)` and `cx.Mutation(...)` site (13 total, see recon
comment) is rewritten to use the typed method. After the migration, this
grep should return zero hits across `~/code/giltine/stampas`:

```
grep -rn 'cx\.\(Query\|Mutation\|Action\)' .
```

Existing callers of the old client (`r.convex.Mutation(...)`,
`e.convex.Query(...)`, `s.convex.Mutation(...)`) become
`r.cc.BatchRunsEnqueue(...)`, etc. The receiver name (`r.convex` →
`r.cc`) updates as part of the rename.

### Test rewrite

`internal/convex/client_test.go` becomes `internal/cc/client_test.go`. The
test server must:
- Accept `POST /api/stampas/<route>` paths.
- Validate the `X-CC-Secret` header.
- Return JSON shapes matching Section 2.

Existing test cases that exercise `/api/query`/`/api/mutation` shape are
deleted — those code paths no longer exist.

## Section 5 — Migration / rollout plan

### Three PRs, in order

1. **cc PR — add routes alongside existing public mutations.**
   - Land the `convex/stampas/` directory with `internalMutation`/
     `internalQuery` functions and the HTTP routes.
   - **Do not delete** `batchRuns.ts`/`runLogs.ts` or change their `mutation`
     exports yet. Both surfaces are live simultaneously.
   - Set `STAMPAS_API_SECRET` on the deployment via Convex dashboard / CLI.
   - Smoke-test:
     ```bash
     SECRET=$(bunx convex env get STAMPAS_API_SECRET)
     curl -X POST https://actions.giltine.cc/api/stampas/ping \
       -H "X-CC-Secret: $SECRET" -H "Content-Type: application/json" \
       -d '{}'
     # → {"ok": true}
     curl -X POST https://actions.giltine.cc/api/stampas/ping \
       -H "X-CC-Secret: wrong" -H "Content-Type: application/json" -d '{}'
     # → {"error": "unauthorized"} (HTTP 401)
     ```

2. **stampas PR — cut over to the typed cc client.**
   - Add the new `convex.api_url` and `convex.api_secret_file` config fields.
   - Keep the old `convex.url` and `convex.admin_key_file` fields tolerated
     (parsed but ignored) for one release so deploy state can roll back.
   - Rebuild the client, migrate every call site.
   - Generate the secret on the stampas host, place it at
     `~/.config/stampas/cc-api-secret`, update the YAML config.
   - Restart stampas, watch for 401s in journalctl.

3. **cc PR — close the hole.**
   - Delete `convex/batchRuns.ts`, `convex/runLogs.ts` (now empty after
     internal-function move).
   - Delete `projects.ensureByOrgRepo`, `projects.getById`,
     `users.ensureByTelegramChatId` from the old files (or delete the files
     entirely if empty).
   - Re-run `bunx convex dev` to regenerate `_generated/api.d.ts`.
   - Verify the curl from issue #23 now returns `404 Could not find public
     function`:
     ```bash
     curl -X POST https://backend.giltine.cc/api/query \
       -H "Content-Type: application/json" \
       -d '{"path":"batchRuns:listPending","args":{"limit":1},"format":"json"}'
     # → 404
     ```

4. **stampas cleanup PR (optional, can defer).** Drop the tolerated old
   config fields from the struct.

### Why not atomic?

A single-PR atomic switch would require coordinating the cc deploy and the
stampas restart to within seconds of each other, with no in-flight runs.
Zero benefit since the public-mutation hole has been live for weeks already
— a few extra hours of overlap during rollout doesn't materially change the
risk surface, and the staged approach gives us a clean rollback at every
step.

## Section 6 — Out of scope (explicitly)

These are deliberately not addressed by this design:

- **Frontend (cc UI) authentication.** Uses Better Auth via Keycloak, served
  on the same `actions.giltine.cc` host but under `/api/auth/*`. Independent
  concern.
- **Rate limiting on `/api/stampas/*`.** Future `gazas`-adjacent work if it
  ever becomes necessary; currently a single trusted client.
- **Per-operation permissions inside the stampas secret.** One secret grants
  every route. If we ever add a second consumer (e.g. presas) that wants a
  narrower surface, that consumer gets its own `/api/<consumer>/*` namespace
  and `<CONSUMER>_API_SECRET` env var — not finer scoping inside the existing
  stampas surface.
- **Mutual TLS / IP allowlisting.** Convex self-hosted on Cloudflare doesn't
  expose either knob easily; the shared secret is the auth boundary.
- **Encryption-at-rest of the stampas secret file.** Mode `0600`, owned by
  the stampas service account, on a host we already trust with the GitHub /
  Forgejo / Telegram tokens. No additional protection added.
- **Migration of internal cc-side callers.** Recon confirmed there are none.
  If a future Convex function or cron starts calling the
  internal-stampas-only functions, it will use the standard
  `internal.stampas.internal.<fn>` import — no HTTP round trip needed.
- **The presas → cc surface.** Presas calls `environments:getById` and
  `environments:recordDeploy`. Same problem (public mutations), separate
  fix, separate issue, modeled on this doc once it lands.

## Done criteria for the implementation issues that follow

The cc implementation issue is done when:
- `convex/stampas/` exists with auth helper, routes, and internal functions.
- All routes in Section 2 are registered and respond correctly to the smoke
  curls.
- `STAMPAS_API_SECRET` is set on the deployment.
- Old `mutation()` / `query()` exports of stampas-called functions are
  deleted (after the stampas PR is live).
- The original anonymous-curl from issue #23 returns 404.

The stampas implementation issue is done when:
- `internal/cc/client.go` exists, typed wrappers per Section 4.
- `grep -rn 'cx\.\(Query\|Mutation\|Action\)' .` returns zero hits.
- `convex.api_url` and `convex.api_secret_file` config fields are wired.
- Stampas runs end-to-end against the new routes (one full
  `/run` → claim → markRunning → log → complete cycle).

## Section 7 — cc → workers `/notify` kick webhook

Added after the main stampas → cc design, to cut enqueue-to-dispatch latency
from each worker's poll interval (3s → 30s backoff) to sub-second.

**Direction:** cc (Convex) → workers (stampas, presas, ...). Reverse of the
rest of this doc.

**Transport:** `POST <url>` for every entry in `WEBHOOK_URLS`, with an
`X-CC-Secret` header. Same header name and same secret value as the worker
→ cc direction — the scheme is symmetric, and one rotation covers every
channel.

**Fan-out:** the kick action reads `WEBHOOK_URLS` (comma-separated), trims
whitespace, drops empties, and fires every URL in parallel via
`Promise.allSettled` so a slow or down worker cannot stall the others.
Each request has a 5s `AbortSignal.timeout`; the action is scheduled with
`ctx.scheduler.runAfter(0, ...)` so the timeout is off the enqueue's
critical path.

**Body:** empty. The webhook is intentionally contentless: cc does not tell
workers which run was enqueued; each worker lists its pending kinds on wake
and filters for the ones it claims.

**Retry policy:** none. Errors are logged (`console.warn`) and swallowed per
URL. Each worker's poll loop is the safety net; a missed webhook just means
the next poll tick (up to 30s later) picks the work up. HTTP status is
likewise not checked — a 401 (secret mismatch) or 404 (wrong URL) on one
worker must not fail the enqueue mutation and must not prevent the other
workers in the list from being kicked.

**Producer sites (every pending-insert and transition-to-pending in cc):**
- `convex/batchRuns.ts` — `enqueueFromCC`, `enqueueRebuild`,
  `transitionFailedRunToPending` (shared by `resumeFailedRun` /
  `discardFailedRun`).
- `convex/stampas/internal.ts` — `batchRunsEnqueue` (the
  `/api/stampas/batch-runs/enqueue` route's backing mutation; fine for
  stampas to receive a kick for its own Telegram-initiated enqueue because
  the Pi-side receiver is a buffered-channel size-1 coalesce).

Each site calls `ctx.scheduler.runAfter(0, internal.stampas.webhook.kick, {})`
after the insert/patch. The action itself lives in `convex/stampas/webhook.ts`
and runs in the default V8 runtime (fetch and `AbortSignal.timeout` are
available).

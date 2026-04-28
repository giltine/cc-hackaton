# ardi project — context map

## What this project is for

Designing, triaging, and shipping work on ardi — retail management
tooling. Threads in this project should expect to read and write
code in the `ardi` Forgejo org.

For work on the autonomous tooling itself (vairas, stampas, presas,
cc), switch to the giltine project. For kmn, switch to the kmn
project.

## The stack

- **`ardi/ardi-crm`** — Next.js + Convex CRM application,
  self-hosted on Dokploy. Primary product surface.
- **ardi admin daemon** — runs in client-side internal servers,
  sends hourly heartbeats and nightly sync reports to ardi-crm's
  Convex tables (`daemonHeartbeats`, `daemonSyncReports`). Source
  repo location: check `list_my_repos` via forgejo-mcp.

Other ardi repos may exist; check `list_my_repos` via forgejo-mcp
when in doubt.

## How work gets shipped

ardi issues run through the same autonomous workflow as giltine and
kmn: design the issue in a thread, vairas implements, the PR triage
process decides what to fix / backlog / dismiss, merge. The mechanics
are documented in the cross-cutting docs below; threads in this
project don't need to know service internals to ship ardi work.

## Authoritative docs

Cross-cutting workflow docs (canonical versions live in
`giltine/cc/docs/claude.ai/`; mirrors here for context):

- **autonomous-workflow-spec.md** — how cc, vairas, stampas, and
  presas fit together
- **issue-process-giltine.md** — how to design and write issues
  for vairas to run
- **review-triage.md** — PR review triage process

If something feels broken in the workflow itself (the agent
misbehaves, the queue is stuck, the review prompt needs tweaking),
that work belongs in the giltine project, not here.

## Working rules

- **Mirrors drift.** Project-knowledge copies are for background.
  Before producing an issue or PR, fetch the live doc from
  `giltine/cc` via forgejo-mcp.
- **Recon before implementation.** Issues touching unverified
  external APIs (Convex admin API, third-party integrations,
  anything that's surprised us before) get a `recon` label and a
  curl-the-endpoint step before code is written.
- **Atomicity.** One concern per issue. Production code changes and
  test-only changes are different concerns.
- **The PR is the human checkpoint.** Review happens after the
  agent finishes; the branch is the safety boundary.

## ardi-specific notes

- **Convex is the backend.** Schema changes need careful thought
  about migrations and existing data shape — daemon heartbeats and
  sync reports have been accumulating since early 2026, so any
  schema change to those tables needs a backwards-compat plan.
- **Forgejo internal network.** Convex reaches Forgejo via the
  internal Docker network (`http://forgejo:3000`), not the public
  URL. The public URL `https://git.giltine.cc` will timeout from
  within Dokploy containers (hairpin NAT). Issues that touch the
  Forgejo integration should reference internal hostnames.
- **Lexical JSON.** Issue descriptions and notes are stored as
  Lexical editor JSON. When pushing content to Forgejo, convert to
  plain text or markdown — Forgejo renders markdown natively.
- **Fire-and-forget scheduling.** Outbound integrations (Forgejo
  push, daemon → cc reporting) use `ctx.scheduler.runAfter(0, ...)`
  so user-facing mutations never block on external systems. Errors
  log but don't throw. `safeAwait` is the standard pattern.
- **presas can stamp out per-PR-branch dev environments.** Useful
  when a PR's effects are best validated against prod-shaped data.
  Triggered via cc; see `giltine/presas` for current state.
- **Label IDs differ from giltine.** The giltine org has its own
  label set (bug=8, chore=16, p3-normal=20, etc.) — those numeric
  IDs do **not** map to ardi org labels. Label calls on ardi repos
  may silently fail if the wrong IDs are used. Check
  `list_repo_labels` via forgejo-mcp for the ardi org's label IDs
  before using `add_issue_labels`.
- **Daemon code is Go; ardi-crm is TypeScript/React.** Pick the
  right agent posture for the file you're touching.

# kmn project — context map

## What this project is for

Designing, triaging, and shipping work on kmn — the Kaunas events
platform. Threads in this project should expect to read and write
code in the `kmn` Forgejo org.

For work on the autonomous tooling itself (vairas, stampas, presas,
cc), switch to the giltine project.

## The stack

- **`kmn/kmn`** — main Next.js + Convex application. Frontend +
  Convex backend, primary product surface.
- **`kmn/kmn-msrv`** — Go data migration service (Payload CMS →
  Convex). Standard `cmd/server/main.go` layout, chi routing,
  Postgres for migration state.

Other kmn repos may exist; check `list_my_repos` via forgejo-mcp
when in doubt.

## How work gets shipped

kmn issues run through the same autonomous workflow as giltine
itself: design the issue in a thread, vairas implements, the PR
triage process decides what to fix / backlog / dismiss, merge.
The mechanics are documented in the cross-cutting docs below;
threads in this project don't need to know service internals to
ship kmn work.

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

## kmn-specific notes

- **Convex is the backend.** Schema changes need careful thought
  about migrations and existing data shape. The kmn-msrv service
  is the canonical reference for prod data migration patterns.
- **presas can stamp out per-PR-branch dev environments.** Useful
  when a PR's effects are best validated against prod-shaped data
  (Convex queries, real bucket contents). Triggered via cc; see
  `giltine/presas` for current state.
- **Label IDs differ from giltine.** The giltine org has its own
  label set (bug=8, chore=16, p3-normal=20, etc.) — those numeric
  IDs do **not** map to kmn org labels. Label calls on kmn repos
  may silently fail if the wrong IDs are used. Check
  `list_repo_labels` via forgejo-mcp for the kmn org's label IDs
  before using `add_issue_labels`.
- **Go in kmn-msrv, TypeScript/React in kmn/kmn.** Pick the right
  agent posture for the file you're touching.

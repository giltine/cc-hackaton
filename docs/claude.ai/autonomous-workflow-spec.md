# Autonomous Workflow — System Overview

The 30,000ft view of how giltine ships work autonomously: a Convex-backed dispatch hub (cc) feeds a queue of `batchRuns`; a Pi-side executor (stampas) claims them; an issue orchestrator (vairas) drives Claude Code agents through Forgejo issues; a dev environment provisioner (presas) stamps out per-branch stacks for Convex/Next.js projects. The pull request is the human review checkpoint — agents always run to completion, the branch is the safety boundary.

---

## 1. Components

- **cc** (`giltine/cc`) — central hub. Convex backend, web UI for dispatching `batchRuns`, project state, the Command Canvas. Source of truth for the queue and the triage surface. **Primary dispatch surface.**
- **stampas** (`giltine/stampas`) — Pi-side executor. Claims `batchRuns` rows from cc and dispatches by `kind`: vairas for `run`/`fix`/`review`, claude for `triage`/`unpack`, local scripts for `rebuild`. Telegram bot is wired in as a **fallback operator console** that enqueues into the same queue. Full architecture in `giltine/stampas/docs/stampas.md`.
- **vairas** (`giltine/vairas`) — Go CLI orchestrator. Spawns Claude Code subprocesses against Forgejo issues, verifies, opens PRs, runs the post-batch review agent.
- **presas** (`giltine/presas`) — dev environment provisioner for Convex/Next.js projects. Stamps out per-PR-branch stacks (Postgres + Convex + MinIO + Next.js) so PR effects can be validated against prod-shaped data. Currently a web service; original CLI-shape descriptions (`presas.yml`, `presas up`) are out of date. For current state, see `giltine/presas/docs/` (when it lands) and the repo itself.
- **vartai** (`giltine/vartai`) — Keycloak → Forgejo OAuth proxy. Lets Claude.ai threads talk to Forgejo on behalf of a logged-in user. Not part of the runtime dispatch path; called out here for completeness.

---

## 2. Dispatch — the `batchRuns` queue

cc owns a Convex collection called `batchRuns`. A row carries:

- `kind` — `run`, `fix`, `review`, `triage`, `unpack`, `rebuild`, `deploy`, `provision`
- `params` — kind-specific (e.g. `{"issues": [37,38]}`, `{"prNumber": 36}`)
- `requestedBy` and `requestedFrom` — provenance (`"cc"`, `"telegram"`, …)

Both cc and the stampas Telegram bot enqueue the same row shape. The executor pulls from a single `BatchRunsListPending` page and doesn't care which surface enqueued what. This is the central simplification of the system: there is one queue, with two front doors.

`deploy` and `provision` rows are excluded from stampas's poll and consumed by presas instead.

---

## 3. vairas — Issue Orchestrator

### 3.1 Invocation

**Via cc (primary):** select issues in the queue UI and dispatch a run. cc enqueues a `kind:"run"` batchRun; stampas claims it and invokes vairas.

**Via Telegram (fallback):**
```
/run kmn kmn 15,16
/fix kmn kmn 42 43,44          # fix issues on existing PR #42
/resume kmn kmn                 # resume interrupted batch
/resume kmn kmn skip 16         # resume, skipping issue #16
```
The bot enqueues into the same `batchRuns` queue.

**Via CLI (local/SSH):**
```bash
vairas run --org kmn --repo kmn --issues 15,16
vairas run --org kmn --repo kmn --issues 15,16 --dry-run   # print prompts only
vairas status                                               # show weekly usage
```
Direct CLI invocation bypasses the queue — useful for local experimentation, but not the day-to-day path.

### 3.2 Run sequence

For each batch of issues:

1. Create a `vairas/{org}-{repo}-{N1}-{N2}` branch in the target repo
2. For each issue in order:
   a. Fetch issue body from Forgejo API
   b. Build a self-contained prompt (issue body + mandatory agent tail)
   c. Spawn `claude -p "<prompt>" --dangerously-skip-permissions --allowedTools "mcp__forgejo__*,Bash,Edit,Read,Write"`
   d. Stream subprocess output to terminal (and stampas archives the combined stdout/stderr to MinIO when configured)
   e. After exit: verify issue is closed + recent commit references `#N`
   f. If verification fails: halt queue, exit non-zero
3. On full success: create a PR from the vairas branch to main via Forgejo API
4. Run the post-batch review agent on the PR diff

### 3.3 Prompt tail (mandatory, always appended)

Every prompt built by vairas ends with:

```
---

## Agent instructions

- Read the full issue above before touching any code.
- Implement everything described in the acceptance criteria.
- Do NOT run /simplify until you believe the implementation is complete and are
  ready to commit. /simplify is a final review step, not an ongoing tool.
- When implementation is complete:
  1. Run /simplify and address any issues it raises.
  2. Commit with message referencing the issue: `Closes #<N>` in the commit body.
  3. Push to the current branch.
  4. Post a summary comment on Forgejo issue #<N> via MCP.
  5. Close the issue via MCP: issue_state_change owner=<org> repo=<repo> index=<N> state=closed.
```

### 3.4 Branch safety model

`--dangerously-skip-permissions` is used intentionally. The vairas branch is the safety boundary — all work lands there, nothing touches main until a PR is reviewed and merged. Mid-run approval interruption was considered and deferred; branch isolation is sufficient for the current phase.

### 3.5 Verifier

After each Claude subprocess exits, vairas calls the Forgejo API to confirm:
- Issue state is `closed`
- One of the last 5 commits on the branch references `#N`

Both must pass. On failure the queue halts.

### 3.6 Concurrency (future)

Current model: sequential. Planned evolution:

- **Layer 1:** an `independent` Forgejo label + `--concurrency N` flag. Issues labelled `independent` can run in parallel.
- **Layer 2:** parse `Depends on: #N` from issue bodies, build a DAG, run independent branches concurrently.
- **Layer 3:** `--target org/repo:N,M` multi-target flag for cross-repo parallelism. Issues in different repos are always independent.

When a worker pauses for any reason, other independent workers continue.

### 3.7 Usage throttle

Local governor, not API-based. vairas tracks issues processed per week in `~/.vairas/usage.json` and exposes flags for a weekly budget, throttle fraction, and force-override. Token-level rate limiting at the API layer is a future concern for a separate service, not in scope here.

---

## 4. presas — Dev Environment Provisioner

presas exists for Convex/Next.js projects (kmn, ardi) where validating a PR usefully requires a prod-shaped backend: real Postgres, real Convex with restored data, real MinIO buckets, the Next.js app pointed at the right branch. It's currently a web service that consumes `kind:"deploy"` and `kind:"provision"` rows from the `batchRuns` queue. The original CLI shape described in earlier specs (`presas.yml`, `presas up`) is out of date.

For the current API and provisioning flow, see `giltine/presas/docs/` (when it lands) and the repo itself. This document deliberately does not duplicate presas's internal contract because it changes faster than the rest of the workflow.

---

## 5. The Full Loop

When everything is wired:

1. **Issue design** — discuss in a Claude.ai thread, draft issue body with full implementation detail, create in Forgejo via MCP, label appropriately. See `issue-process-giltine.md` for the design rules.
2. **Dispatch** — select issues in cc and queue a run. The bot's `/run org repo N,N` command is a fallback for the same path. Either enqueues a `kind:"run"` batchRun.
3. **stampas claims** — the executor's poll loop (or webhook kick) picks up the row, marks it `running`, hands to vairas.
4. **vairas runs the batch** — branch creation, per-issue agent loop, verifier, PR.
5. **Review agent** — vairas runs its automated reviewer on the PR diff and posts a structured comment with `<!-- vairas-review round=N -->`.
6. **Triage** — fix-on-PR / backlog / dismiss decisions. Dispatched via cc, Telegram `/triage`, or manually in a Claude.ai thread (auto-triage as a switch on the batch is a future direction, not yet built). See `review-triage.md`.
7. **Fix loop** — fix-on-PR issues dispatched back to the same PR branch via cc or Telegram `/fix`. Re-review, re-triage. After round 2, only 🔴 must-fix findings justify another cycle.
8. **Merge** — human makes the final call.

---

## 6. cc as the surface

The relationship with cc has settled: cc is not a future home for workflow features, it **is** the workflow's surface.

- **The queue** is a Convex collection cc reads and writes. cc's UI is the primary dispatch surface; agents and the Telegram bot are equal-footing co-writers.
- **Project state** (active runs, PR review state, recent batches) lives in cc and is observable from anywhere with credentials.
- **The triage button** on a PR row dispatches a `kind:"triage"` batchRun; the triage prompt embedded in stampas does the rest.
- **Auto-triage** (when it ships) will be a switch on a queued batch (or on the entire queue), not a separate service.

CLI tools (vairas, the future presas CLI if it returns) and Telegram operate **on top of** the same Convex layer. There is one queue.

---

## 7. Naming Register

| Name    | Meaning             | Role                                     |
|---------|---------------------|------------------------------------------|
| cc      | Command Canvas      | Central hub: queue, UI, project state    |
| vairas  | rudder / helm       | Issue orchestrator (Go CLI)              |
| stampas | stamp / seal        | Pi daemon, batchRun executor             |
| presas  | press               | Dev environment provisioner              |
| vartai  | gates               | Keycloak → Forgejo OAuth proxy           |
| sietas  | sieve *(retired)*   | Former name for the triage process       |

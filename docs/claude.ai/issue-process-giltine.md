# Issue Process — giltine

## Overview

Issues for giltine tools (vairas, presas, stampas, vartai, cc) are designed in Claude.ai project threads, then created in Forgejo with full implementation specs. Agents execute them either individually in Zed or batched into sequential vairas runs that produce a single PR. The pull request is the human review checkpoint — agents always run to completion.

Runs are primarily dispatched via cc, which enqueues `batchRuns` that stampas claims and executes. Telegram (`/run`, `/fix`, `/triage`) is a fallback operator console for the same queue. The vairas CLI still works for local/SSH use.

## How issues are created

1. Discuss the problem and approach in a Claude.ai thread
2. Draft the issue body with full implementation detail
3. Create the issue in Forgejo via MCP
4. Add labels: type (`bug`, `enhancement`, `feature`, `chore`, `docs`), priority (`p1-critical` through `p3-normal`), and `recon` if the issue hits unverified external APIs
5. Hand to a Claude Code agent — either directly in Zed or queued for a vairas batch via cc (or Telegram as fallback)

The issue body should be self-contained — the agent shouldn't need to read the Claude.ai conversation to understand what to build. Include: clear scope, specific technical instructions (file locations, function signatures, API patterns), dependency notes, and done criteria.

## Before writing

Always fetch both:

1. **The issue itself** — title, body, labels
2. **All existing comments** — there may be prior context, a partial spec, or discussion not visible in the body

If related issues are referenced (e.g. "similar to #X", "depends on #Y"), fetch those too before writing anything.

## Labels

### `recon` — Reconnaissance before implementation

Apply `recon` when the issue involves integrating with an external API whose behavior hasn't been verified yet. This is critical for presas (Dokploy, Convex admin API, MinIO) and vartai (Keycloak) — APIs that can surprise you with wrong auth schemes, tRPC instead of REST, empty fields, or undocumented behavior.

**Apply `recon` when:**
- The issue calls API endpoints that haven't been used before
- The implementation depends on response shapes that are assumed, not confirmed
- The issue body contains phrases like "verify against Swagger", "exact endpoint TBD", or "may differ from docs"
- A previous issue in the same area hit unexpected API behavior

**What happens when `recon` is present:**

Before any code is written, a reconnaissance step runs. This can be done by the Claude Code agent or by Ignas manually — whoever is faster. The recon step:

1. Curl each relevant API endpoint with real credentials against the live service
2. Document the actual request/response for each endpoint
3. Post findings as a comment on the issue
4. If the API behaves differently than expected, update the issue body to match reality
5. Remove the `recon` label
6. Proceed with implementation

**The recon comment template:**

```markdown
## Recon findings

### `POST /api/compose.create`
Request:
​```json
{"projectId": "abc", "environmentId": "xyz", "name": "test-compose", ...}
​```
Response (201):
​```json
{"composeId": "...", "name": "test-compose", ...}
​```
Notes: `environmentId` is required even though docs say optional.

### `GET /api/compose.one?composeId=...`
Response (200):
​```json
{...}
​```
Notes: Returns full compose config including env vars.
```

**Why this matters:** Every debugging session on presas followed the same pattern — the agent wrote code against assumed API behavior, then we spent 30+ minutes debugging when the assumption was wrong. Five minutes of curling up front prevents an hour of guessing later.

## Execution modes

### Individual (Zed / Claude Code)

Run a single issue in a fresh Zed/Claude Code thread. Best for:

- Exploratory or high-risk changes where you want to watch the agent work
- One-off fixes that don't batch naturally
- Issues with the `recon` label (recon step is interactive)

### Batched (cc → stampas → vairas)

Run multiple issues sequentially on a single branch, producing one PR. Dispatch via cc (primary) by selecting the issues and triggering the run, or via Telegram as a fallback:

```
/run giltine vairas 68,69,70
```

Either path enqueues a `kind:"run"` batchRun, which stampas claims and hands to vairas. Each issue runs through: agent → recovery → verifier. The next issue only starts after the previous one passes. All commits land on the same `vairas/giltine-vairas-68-69-70` branch, and vairas creates the PR automatically on completion.

**Best for:**

- A chain of related issues that build on each other
- Code review findings split into multiple focused fix issues
- Chore/hygiene batches

**Batching rules:**

- Issues run in the order specified — put foundational changes first
- Each agent sees the previous agent's committed code on the same branch
- If any issue fails verification (even after recovery), the queue halts
- If a run is interrupted, resume via cc or `/resume org repo` in Telegram

## Review workflow

Review happens **after** the agent finishes and the PR is open — not mid-implementation. The process:

1. vairas (or the Zed agent) completes the issue and opens/updates the PR
2. vairas runs its automated review agent on the PR diff
3. Triage the review (via cc, Telegram `/triage`, or manually in a Claude.ai thread — see review-triage.md)
4. Review the PR — check the diff, check out the branch locally if needed for functional testing
5. If adjustments are needed: write fix issues, dispatch them to the same PR via cc or `/fix org repo N X,Y`
6. If the fixes are trivial: paste notes into a Zed agent session, fix directly, push as separate commits
7. Merge when satisfied

This is more effective than mid-implementation checkpoints because you can see the full result in context and iterate quickly.

## Designing for batching

When fleshing out multiple related issues in a session, think about the batch:

- **Order the issues** so each builds on the previous one's output
- **Note in each issue body** if it runs after a specific issue in the batch: "This issue runs after #N on the same branch. Read the current state of the files — structure may have changed."
- **Keep scope tight per issue** — a batch of 3 focused issues is more reliable than 1 giant issue. If an agent fails on issue 3 of 3, you keep the work from issues 1 and 2.
- **Issues that touch the same files belong in the same batch** — this produces one coherent PR and avoids merge conflicts between branches. Order them carefully and add explicit notes about expected state (e.g., "This issue runs after #N. Read the current state of `runner.go` — a new function was added."). If two issues modify the same file for the same reason, consider merging them into one issue instead.
- **Issues that touch entirely different files should be separate batches** — they produce cleaner, independent PRs and can eventually run as parallel vairas batches once concurrency lands. Don't serialize work that doesn't need to be serialized.

## Issue body structure

```markdown
## Goal

One sentence: what this issue achieves.

## Context (if needed)

Why this is being done, what changed, what we learned from a previous issue.

## What to build

Specific implementation instructions. For API integrations, include:
- Endpoint paths, methods, expected payloads
- How errors should be handled
- How this integrates with existing code (which files, which functions)

## Scope

What's in and what's explicitly out.

## Agent instructions

(Only for Zed-executed issues — vairas appends its own tail automatically)

Standard tail — read relevant files, implement, /simplify, commit, push, comment, close.
```

The body ends after the standard sections. Don't include a dispatch command (cc handles dispatch from the queue UI; Telegram users type their own command from anywhere).

## Agent tail instructions

### For vairas-executed issues

vairas appends its own tail automatically from the prompt template. You don't need to include one — vairas handles it. Focus the issue body on the implementation spec.

### For Zed-executed issues

Include the standard tail manually:

```
## Agent instructions

- Read the relevant files fully before starting.
- Implement everything described above.
- Do NOT run /simplify until implementation is complete.
- When done:
  1. Run /simplify and address any issues.
  2. Commit with message referencing the issue: `Closes #N` in the commit body.
  3. Push to the current branch.
  4. Post a summary comment on this issue via MCP.
  5. Close this issue via MCP.
```

## Cross-issue awareness

- If the issue modifies shared infrastructure (client code, config schema), check whether other open issues depend on the current shape of those files
- If the issue is a fix for something a previous issue got wrong, frame the instructions as a delta — what changes vs. what stays
- Hard dependencies: call out with `⚠️ Depends on #X` at the top of the issue body

## Debugging protocol

When an agent (or Ignas) hits unexpected behavior during implementation:

1. **Don't guess.** Stop implementing and switch to diagnosis.
2. **Curl the endpoint directly** with the exact parameters the code is using. Paste the full request and response.
3. **Check with `--verbose`** — if verbose logging is in place, the request/response log tells you exactly where the chain breaks.
4. **Document what you found** as a comment on the issue before attempting a fix.
5. **If the fix requires a code change to shared infrastructure** (client, config), create a separate fix issue rather than bundling it into the current one.

This prevents the "roll the dice" pattern where you keep making speculative changes hoping one sticks. Diagnosis first, then targeted fix.

## Batching and parallelism

The core rule: **file overlap determines batch boundaries.**

### Same batch (one branch, one PR)

Issues that share files MUST go in the same vairas batch. This is non-negotiable for two reasons:

1. **Coherent review** — the reviewer sees all changes to a file in one diff, not scattered across PRs
2. **No merge conflicts** — separate branches touching the same files will conflict when merging

Within a same-file batch, order matters. Put the foundational change first. Each issue body should note what the previous issue changed: "This runs after #N on the same branch. `runner.go` now has a `HandleUnpack` function."

Also batch together issues with dependency chains (issue B reads what issue A writes) or shared config/schema changes, even if the files don't literally overlap.

### Separate batches (separate branches, separate PRs)

Issues that touch entirely different files SHOULD be separate batches. This keeps PRs focused and independent, and enables parallel execution once vairas grows concurrency support. Don't serialize work that doesn't need to be serialized.

Different repos are always independent — always separate batches.

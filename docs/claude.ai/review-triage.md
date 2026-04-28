# Review Triage

**What this is:** The process of taking a vairas PR review and deciding
what gets fixed before merge, what goes to backlog, and what gets
dismissed.

**When it runs:** after vairas posts a review comment on a PR. Triage
can be launched three ways:

- **cc** — the primary surface. One click on a PR row in the queue
  enqueues a `kind:"triage"` batchRun.
- **Telegram** — `/triage <org> <repo> <pr#>` enqueues the same row
  via the bot.
- **Manually** — paste the prompt below into a Claude.ai project
  thread for ad-hoc triage.

The framework is the same in all three cases. The cc and Telegram
paths are claimed by stampas, which runs the agent prompt embedded at
`giltine/stampas/docs/triage-prompt.md`. This doc is the human-facing
description of the same framework — kept in sync with the prompt by
hand. If the two ever drift, the embedded prompt wins for agent
behaviour and this doc gets updated.

---

## The Manual Prompt

For ad-hoc triage in a Claude.ai thread:

> Let's triage the review on `{org}/{repo}` PR #{N}.
>
> For each finding, decide:
> 1. **Fix on PR** — create an issue to run on the PR branch (via cc,
>    Telegram `/fix`, or `vairas run --pr {N} --issues X`)
> 2. **Backlog** — create an issue for after the PR merges
> 3. **Dismiss** — not worth acting on (style nit, won't-fix, or
>    invalid)
>
> Rules:
> - Stay atomic: one concern per issue. Bundling unrelated fixes into
>   one issue is how we introduce new bugs while fixing old ones.
> - Exception: multiple findings touching the same files for the same
>   reason (e.g., "harden assertions" across test files) can be
>   bundled if they share a single concern.
> - Production code changes and test-only changes are different
>   concerns — don't bundle them.
> - Verify the finding before creating issues. If the reviewer claims
>   something was added or changed, check the diff. Hallucinated
>   findings get dismissed, not acted on.
> - After creating all issues, post the deferred marker on the PR
>   (see "After triage" below).

---

## Decision Framework

### Fix on PR

Create a fix issue when:

- The finding is a real bug (🔴 must-fix) — data race, incorrect
  logic, missing error handling
- The finding is a meaningful gap in the code this PR introduces —
  weak assertions, missing edge case coverage
- The fix is small and scoped to files already touched by the PR
- The fix doesn't change the architecture or public API of the code

Bundle multiple findings into ONE issue only when they share all of:

- Same concern (e.g., "strengthen test assertions")
- Same or closely related files
- No production code changes mixed with test-only changes

**Verification-blocking carve-out.** A 🔴 finding that blocks the
human's ability to verify the PR may be promoted to fix-on-PR even
when it touches files outside the PR's direct scope, provided the fix
is small, scoped to one file (or a few tightly related files), and
has zero overlap with any other fix-on-PR issue in the same batch.
Signals: validator mismatches, schema drift, build breaks, runtime
errors hit when invoking documented PR steps. Style preferences and
refactor suggestions never qualify — only 🔴 bugs do.

### Backlog (standalone issue, runs after merge)

Create a backlog issue when:

- The finding is valid but touches production code design (refactors,
  API changes, new abstractions)
- The fix has knock-on effects beyond the PR's scope
- The finding is an enhancement that improves the codebase but isn't
  required for this PR to be correct
- The finding would benefit from its own focused PR with a clean diff

### Dismiss

Dismiss when:

- The finding is a hallucination — the reviewer claims something
  exists in the code that doesn't
- The finding is a pure style preference with no functional impact
- The finding is already tracked in an existing issue
- The finding contradicts an intentional design decision

When dismissing, note why briefly so we don't re-litigate it on the
next review round. The description goes into the
`<!-- triage-dismissed -->` block (see below).

---

## After Triage — Post the Markers

**Mandatory whenever any findings are triaged to backlog or
dismissed.** The review agent reads these markers automatically
before the next review round; without them, dismissed and deferred
findings get re-flagged.

### Comment template

```markdown
<!-- triage-deferred issues=104,106 -->
<!-- triage-dismissed -->
- gofmt alignment (style nit, no functional impact)
- GetDefaultBranch duplicates formatIssueList (already tracked in #97)
<!-- /triage-dismissed -->

📋 **Triage summary for review round N:**
- **Fix on PR:** #103, #105
- **Backlog:** #104 — Validate baseBranch against existing PR base
  ref, #106 — Skip unnecessary GetDefaultBranch on resume
- **Dismissed:** gofmt alignment (style nit), formatIssueList
  duplication (tracked in #97)
```

Include only the markers that apply. If nothing was deferred, omit
the `triage-deferred` line. If nothing was dismissed, omit the
`triage-dismissed` block. The human-readable summary below is
optional but recommended for PR history readability.

### Deferred marker format

```
<!-- triage-deferred issues=104,106 -->
```

- Issue numbers comma-separated, no spaces
- Only backlog issue numbers — fix-on-PR issues don't need to be in
  the marker (they'll be resolved before the next review)

### Dismissed marker format

```
<!-- triage-dismissed -->
- description of finding (reason for dismissal)
<!-- /triage-dismissed -->
```

- Block tags because dismissed findings need free-text descriptions
  rather than issue numbers
- Each line: `- ` followed by a short description and parenthetical
  reason
- Descriptions should be specific enough for the review agent to
  match against future findings (e.g., "gofmt struct field
  alignment", not just "style nit")

### Legacy markers

Older PRs may carry `<!-- sietas-deferred -->` and
`<!-- sietas-dismissed -->` markers from before the rename. They are
historical artifacts and not migrated; the rename was deployed when
no PRs were mid-cycle, so no live triage state was lost.

---

## Severity Scale

| Severity | Meaning | Default triage |
|---|---|---|
| 🔴 Must fix | Bugs, data loss, security, test failures | Fix on PR |
| 🟡 Should fix | Code smell, missing edge case, fragile pattern | Fix on PR if small, backlog if invasive |
| 🔵 Consider | Style, alternative approach, minor improvement | Backlog or dismiss |

---

## Issue Creation Conventions

### Fix-on-PR issues

- Title: descriptive of the change, not the finding
- Body: starts with `⚠️ Runs on PR #N branch via vairas run --pr N
  --issues <this>` (or the cc / Telegram equivalent)
- Labels: appropriate type (`bug`, `chore`) + priority
- Scope section: explicitly state what's in and out
- No agent tail — vairas appends its own

### Backlog issues

- Title: describes the improvement
- Body: references the PR and review finding for context
- Labels: `enhancement` or `chore` + priority
- Can note "after #N merges" if there's a dependency
- **Will be included in the deferred marker** — collect the issue
  numbers after creation

---

## Known Risks

### Review-fix loops

Each review round can flag new issues, including ones introduced by
the previous fix. This creates a potentially infinite loop:
review → fix → review → fix → ...

Mitigations:

- Re-reviews after fix issues focus on whether the fix is correct and
  whether it introduced regressions — not on hunting new style nits.
- After round 2, only 🔴 must-fix findings justify another fix cycle.
  This is enforced by the round-detection logic in vairas's review
  agent; round count comes from `<!-- vairas-review round=N -->`
  markers on PR comments.
- Deferred backlog issues are communicated to the review agent via
  `<!-- triage-deferred issues=X,Y -->` markers, and dismissed
  findings via `<!-- triage-dismissed -->` blocks, preventing
  re-flagging of already-triaged findings.
- The human makes the final call on whether to keep iterating or
  merge.

### Hallucinated findings

The review agent can claim code exists that doesn't. Before creating
any fix issue:

- Read the actual diff — does the code the reviewer references exist?
- If the finding says "X was added by #Y," verify against the actual
  commits.
- If the claim doesn't match reality, dismiss the finding and note
  it.

This is the review-side equivalent of the `recon` principle: verify
before acting.

### Fix issues introducing new bugs

Every fix issue that touches production code is a chance to introduce
a regression. This is why:

- Test-only fixes and production code fixes are separate issues
- Each issue has a tight scope with explicit boundaries
- The agent runs `/simplify` and tests before committing

---

## Future: auto-triage

The long-term goal is to automate this process for low-friction
cases. Auto-triage is **not** a separate service — it's a switch on a
queued batch (or on the entire queue) that, once the post-batch
review lands, automatically:

1. Dispatches a `kind:"triage"` batchRun via cc
2. stampas claims it and runs the embedded triage prompt against the
   PR
3. Fix-on-PR and backlog issues are created automatically
4. The triage markers are posted on the PR

The triage agent is the same one that runs today; the only new thing
is whether it fires automatically vs. waiting for a human button-
press.

Prerequisites:

- Review agent output is reliable enough that auto-triage doesn't
  compound bad findings into bad issues
- Some way to gate auto-triage to "safe" cases — e.g., tightly-
  scoped PRs, low-severity findings only, no carve-outs needed
- A clear escape hatch: auto-triage decisions should be inspectable
  and reversible from cc

Until auto-triage ships, triage runs by human dispatch — via cc,
Telegram, or a Claude.ai thread. The framework is the same either
way.

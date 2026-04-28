# giltine project — context map

## What this project is for

Designing, triaging, and shipping work across giltine's internal
tooling stack: cc, vairas, stampas, presas, vartai, and any future
giltine-prefixed services. Threads in this project should expect to
read and write code in the `giltine` Forgejo org.

For work in product orgs (kmn, ardi, etc.), use that org's project.

## The stack at a glance

- **cc** (`giltine/cc`) — central hub. Convex backend, web UI for
  dispatching batchRuns, project state, the Command Canvas. Source of
  truth for the autonomous workflow's queue and the triage surface.
- **vairas** (`giltine/vairas`) — Go CLI orchestrator. Spawns Claude
  Code subprocesses against Forgejo issues, verifies, opens PRs, runs
  the post-batch review agent.
- **stampas** (`giltine/stampas`) — Go daemon on a Raspberry Pi.
  Claims batchRuns from cc and dispatches to vairas / claude / local
  scripts. Telegram bot is the fallback operator console.
- **presas** (`giltine/presas`) — dev environment provisioner. Stamps
  out Postgres + Convex + MinIO + Next.js stacks per PR branch.
  Currently a web service; older docs that describe a CLI shape
  (`presas.yml`, `presas up`) are out of date and should not be
  trusted.
- **vartai** (`giltine/vartai`) — OAuth proxy from Keycloak to
  Forgejo MCP. Lets Claude.ai threads talk to Forgejo on behalf of a
  logged-in user.

## Authoritative docs

These are the canonical references for how the autonomous workflow
operates and how to write good issues for it. Project-knowledge
copies here are *mirrors* — the live versions live in repos.

### Cross-cutting (live in `giltine/cc/docs/claude.ai/`)

- **autonomous-workflow-spec.md** — overview of how cc, vairas,
  stampas, and presas fit together. The 30,000ft view.
- **issue-process-giltine.md** — how to design and write issues for
  vairas to run. Atomicity, recon labels, batching rules, debugging
  protocol, issue body structure.
- **review-triage.md** — PR review triage process. When to fix on PR,
  when to backlog, when to dismiss, marker conventions.

### Service-specific (live in each service's repo)

- **`giltine/stampas/docs/stampas.md`** — what stampas actually is,
  how it dispatches batchRuns, full Telegram command surface, marker
  formats, configuration.
- **`giltine/stampas/docs/triage-prompt.md`** — the literal prompt
  the triage agent receives. Edits here change agent behaviour.
  Embedded into stampas at build time via `go:embed`.

Other service-specific docs (vairas, presas, cc itself, vartai) are
planned but not yet written. Until they exist, read the relevant
repo's source — `main.go`, `internal/`, `go.mod`.

## Working rules

- **Mirrors drift.** Project-knowledge copies are for background
  while discussing things. When about to produce an issue, PR, or
  anything else that goes back into the system, fetch the relevant
  doc from `main` via forgejo-mcp first. The repo is the source of
  truth, always.
- **Recon before implementation.** Issues that touch unverified
  external APIs (Dokploy, Convex admin API, anything that surprised
  us before) get a `recon` label and a curl-the-endpoint step before
  code is written. See issue-process-giltine.md.
- **Atomicity.** One concern per issue. Production code changes and
  test-only changes are different concerns. Bundling unrelated fixes
  in one PR is how regressions get introduced.
- **The PR is the human checkpoint.** Mid-implementation approval
  was tried and abandoned. The branch is the safety boundary; review
  happens after the agent finishes.
- **Use forgejo-mcp proactively.** When a thread names an issue
  number, repo, or PR, read it via MCP rather than asking clarifying
  questions a tool call would answer.

## Label IDs (giltine org)

```
bug=8       enhancement=10   feature=15
chore=16    docs=17
p1-critical=18   p2-high=19   p3-normal=20
recon=51
```

`needs-review` (50) is deprecated; don't apply it on new issues.
The PR review is the checkpoint.

## Naming register (Lithuanian)

| Name    | Meaning             | Role                                     |
|---------|---------------------|------------------------------------------|
| vairas  | rudder / helm       | issue orchestrator (Go CLI)              |
| stampas | stamp / seal        | Pi daemon, batchRun executor             |
| presas  | press               | dev environment provisioner              |
| vartai  | gates               | Keycloak → Forgejo OAuth proxy           |
| cc      | Command Canvas      | central hub: queue, UI, project state    |
| sietas  | sieve *(retired)*   | former name for the triage process       |

Older PRs and code may reference `sietas` and `sietas-*` markers.
The term has been retired in favour of "triage" and the marker
namespace was renamed to `triage-*` in stampas#164 / vairas#146.

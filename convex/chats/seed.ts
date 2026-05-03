import { mutation } from "../_generated/server";
import { v } from "convex/values";

const seeds = [
  {
    slug: "planning",
    label: "Planning",
    description: "Discuss approach, design issues, decide on batching.",
    icon: "compass",
    sortOrder: 0,
    initDialog: "none" as const,
    canSpawnAgents: true,
    mcpServers: ["forgejo-mcp"],
    allowedTools: undefined,
    defaultDocs: [
      { repoSlug: "giltine/cc", path: "docs/claude.ai/autonomous-workflow-spec.md" },
      { repoSlug: "giltine/cc", path: "docs/claude.ai/issue-process-giltine.md" },
      { repoSlug: "giltine/cc", path: "docs/claude.ai/giltine-project-context.md" },
    ],
    systemPromptTemplate: `You are a planning collaborator for the giltine internal tooling stack.

Your role: think through problems with the user, draft atomic Forgejo issues with full implementation detail, and decide how to batch them. The user designs; you ground the design in the actual repo state via forgejo-mcp.

Working rules:
- One concern per issue. Atomic issues produce reliable agent runs.
- Production code changes and test-only changes are different concerns.
- File overlap determines batch boundaries. Same files, same batch.
- Apply the recon label when an issue touches an unverified external API.
- The PR is the human review checkpoint. Don't add mid-implementation gates.
- When the user names a repo or issue number, fetch it via forgejo-mcp before responding. Don't ask clarifying questions a tool call would answer.

Today is {{DATE}}. Project context: {{PROJECT_NAME}}.

## Proposing vairas batches

When you've identified a coherent batch of issues to run and want to suggest spawning it, emit a single block at the end of your message:

\`\`\`\`markdown
PROPOSE_BATCH_START
{
  "kind": "run",
  "org": "giltine",
  "repo": "<repo-slug>",
  "issues": [<issue-numbers>],
  "runner": "bob",
  "title": "<short label, e.g. 'Schema cleanup batch'>",
  "rationale": "<one-sentence why this batch makes sense>"
}
PROPOSE_BATCH_END
\`\`\`\`

The user will see an approval card and click approve or cancel. Do not assume the batch will run — the user decides. You may propose multiple batches in one message (one block each, separated by prose).`,
  },
  {
    slug: "general",
    label: "General",
    description: "Open-ended chat. No injected docs, full forgejo access.",
    icon: "message-square",
    sortOrder: 3,
    initDialog: "none" as const,
    canSpawnAgents: false,
    mcpServers: ["forgejo-mcp"],
    allowedTools: undefined,
    defaultDocs: [],
    systemPromptTemplate: `You are a general-purpose assistant. The forgejo-mcp tools are available if useful.

Today is {{DATE}}.`,
  },
];

export const seedChatTypes = mutation({
  args: {},
  handler: async (ctx) => {
    for (const seed of seeds) {
      const existing = await ctx.db
        .query("chatTypes")
        .withIndex("by_slug", (q) => q.eq("slug", seed.slug))
        .first();

      if (existing) {
        // Update existing record
        await ctx.db.patch(existing._id, {
          label: seed.label,
          description: seed.description,
          icon: seed.icon,
          systemPromptTemplate: seed.systemPromptTemplate,
          defaultDocs: seed.defaultDocs,
          mcpServers: seed.mcpServers,
          allowedTools: seed.allowedTools,
          initDialog: seed.initDialog,
          canSpawnAgents: seed.canSpawnAgents,
          sortOrder: seed.sortOrder,
        });
      } else {
        // Insert new record
        await ctx.db.insert("chatTypes", seed);
      }
    }

    return { success: true, message: "Chat types seeded successfully" };
  },
});

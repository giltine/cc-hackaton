import { internalQuery } from "../_generated/server";
import { v } from "convex/values";

const STALE_DOC_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

/**
 * Assembles the complete system prompt for a chat by combining:
 * - The chat type's template with substituted placeholders
 * - Cached reference documents from injectedDocs
 * - A metadata footer with context info
 */
export const assemble = internalQuery({
  args: { chatId: v.id("chats") },
  handler: async (ctx, { chatId }): Promise<string> => {
    // 1. Load chat, chatType, and project (if set)
    const chat = await ctx.db.get(chatId);
    if (!chat) {
      throw new Error(`Chat ${chatId} not found`);
    }

    const chatType = await ctx.db.get(chat.typeId);
    if (!chatType) {
      throw new Error(`Chat type ${chat.typeId} not found`);
    }

    let project = null;
    if (chat.projectId) {
      project = await ctx.db.get(chat.projectId);
    }

    // 2. Substitute placeholders in the template
    const today = new Date().toISOString().split("T")[0]; // YYYY-MM-DD format
    const projectName = project?.displayName ?? "No project selected";

    let prompt = chatType.systemPromptTemplate
      .replace(/\{\{TYPE_LABEL\}\}/g, chatType.label)
      .replace(/\{\{DATE\}\}/g, today)
      .replace(/\{\{PROJECT_NAME\}\}/g, projectName);

    // 3. Render reference documents section
    if (chatType.defaultDocs.length > 0) {
      const docSection = await renderDocsSection(ctx, chatType.defaultDocs);
      prompt += "\n\n" + docSection;
    }

    // 4. Skip type-specific context rendering (MVP - both planning and general return null)
    // This is where unpacking/triage context would go in post-MVP

    // 5. Append metadata footer
    const footer = renderMetadataFooter({
      date: today,
      projectName,
      chatTypeLabel: chatType.label,
      tags: chat.tags,
    });
    prompt += "\n\n" + footer;

    return prompt;
  },
});

/**
 * Renders the reference documents section with cached docs from injectedDocs
 */
async function renderDocsSection(
  ctx: any,
  defaultDocs: Array<{ repoSlug: string; path: string; label?: string }>,
): Promise<string> {
  const now = Date.now();
  let section = "## Reference documents\n\n";
  section +=
    "These are the canonical references for this conversation. They are mirrors\n";
  section +=
    "of files in the giltine repos and may drift; the repo on `main` is always\n";
  section += "the source of truth.\n";

  const missingDocs: string[] = [];
  const staleDocs: string[] = [];

  for (const docSpec of defaultDocs) {
    const doc = await ctx.db
      .query("injectedDocs")
      .withIndex("by_path", (q: any) =>
        q
          .eq("repoSlug", docSpec.repoSlug)
          .eq("path", docSpec.path)
          .eq("ref", "main"),
      )
      .first();

    section += "\n";
    section += `### ${docSpec.repoSlug} — ${docSpec.path}\n\n`;

    if (!doc) {
      // Document is missing from cache
      const [owner, repo] = docSpec.repoSlug.split("/");
      section += `⚠️ **Document not cached.** Use \`forgejo-mcp:get_file_content\` with:\n`;
      section += `- owner: ${owner}\n`;
      section += `- repo: ${repo}\n`;
      section += `- filePath: ${docSpec.path}\n`;
      section += `- ref: main\n`;
      missingDocs.push(`${docSpec.repoSlug}/${docSpec.path}`);
    } else {
      // Document is cached - render it
      const fetchedAt = new Date(doc.fetchedAt).toISOString();
      section += renderDocBlock({
        repo: docSpec.repoSlug,
        path: docSpec.path,
        ref: "main",
        fetched: fetchedAt,
        content: doc.content,
      });

      // Check if stale
      if (now - doc.fetchedAt > STALE_DOC_MS) {
        staleDocs.push(`${docSpec.repoSlug}/${docSpec.path}`);
      }
    }
  }

  // Add stale warning if any docs are old
  if (staleDocs.length > 0) {
    section += "\n\n";
    section += "⚠️ **Some cached documents are over 7 days old.** ";
    section +=
      "If you need the latest version, fetch directly from the repo via forgejo-mcp.\n";
  }

  return section;
}

/**
 * Renders a single document block with provenance metadata
 */
function renderDocBlock(opts: {
  repo: string;
  path: string;
  ref: string;
  fetched: string;
  content: string;
}): string {
  let block = `<doc repo="${opts.repo}" path="${opts.path}" ref="${opts.ref}" fetched="${opts.fetched}">\n`;
  block += opts.content;
  if (!opts.content.endsWith("\n")) {
    block += "\n";
  }
  block += "</doc>\n";
  return block;
}

/**
 * Renders the metadata footer with context info
 */
function renderMetadataFooter(opts: {
  date: string;
  projectName: string;
  chatTypeLabel: string;
  tags: string[];
}): string {
  let footer = "---\n\n";
  footer += `**Today:** ${opts.date}\n`;
  footer += `**Project:** ${opts.projectName}\n`;
  footer += `**Chat type:** ${opts.chatTypeLabel}\n`;
  if (opts.tags.length > 0) {
    footer += `**Tags:** ${opts.tags.join(", ")}\n`;
  }
  return footer;
}

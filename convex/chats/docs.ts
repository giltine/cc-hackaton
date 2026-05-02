"use node";

import { internalAction, internalMutation, internalQuery } from "../_generated/server";
import { v } from "convex/values";
import { internal } from "../_generated/api";
import { forgejoErrorMessage } from "../forgejoApi";
import { createHash } from "node:crypto";

type ForgejoFileContent = {
  content: string;       // decoded text
  contentHash: string;   // sha256 hex of the decoded content
  byteSize: number;      // length of the decoded content
  sha: string;           // forgejo's blob SHA (for future change detection)
};

async function fetchForgejoFileContent(
  baseUrl: string,
  token: string,
  owner: string,
  repo: string,
  path: string,
  ref: string,
): Promise<ForgejoFileContent> {
  const url = new URL(
    `${baseUrl}/api/v1/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodeURI(path)}`,
  );
  url.searchParams.set("ref", ref);

  const res = await fetch(url.toString(), {
    headers: {
      Authorization: `token ${token}`,
      Accept: "application/json",
    },
  });

  if (!res.ok) {
    throw new Error(
      await forgejoErrorMessage(`/repos/${owner}/${repo}/contents/${path}`, res),
    );
  }

  const body = (await res.json()) as any;

  // Check for error payload first (Forgejo returns 200 with error body for missing files)
  if (body.message && !Array.isArray(body)) {
    const errorDetail = body.errors ? ` - ${body.errors.join(', ')}` : '';
    throw new Error(`Forgejo API error: ${body.message}${errorDetail}`);
  }

  // Directory paths return arrays
  if (Array.isArray(body)) {
    throw new Error(`Expected file at ${path}, got directory listing`);
  }

  if (body.type !== "file") {
    throw new Error(`Expected file at ${path}, got type=${body.type}`);
  }
  if (body.encoding !== "base64" || typeof body.content !== "string") {
    throw new Error(`Unexpected response shape for ${path}`);
  }

  // Strip newlines, decode, hash
  const cleaned = body.content.replace(/\n/g, "");
  const bytes = Buffer.from(cleaned, "base64");
  const text = bytes.toString("utf8");
  const contentHash = createHash("sha256").update(bytes).digest("hex");

  return {
    content: text,
    contentHash,
    byteSize: bytes.length,
    sha: body.sha ?? "",
  };
}

export const refreshDoc = internalAction({
  args: {
    repoSlug: v.string(),
    path: v.string(),
    ref: v.optional(v.string()),
  },
  handler: async (ctx, { repoSlug, path, ref }) => {
    const refValue = ref ?? "main";
    const [owner, repo] = repoSlug.split("/");
    const baseUrl = process.env.FORGEJO_URL ?? "https://git.giltine.cc";
    const token = process.env.FORGEJO_TOKEN;
    if (!token) throw new Error("FORGEJO_TOKEN not set");

    try {
      const file = await fetchForgejoFileContent(
        baseUrl, token, owner, repo, path, refValue,
      );
      await ctx.runMutation(internal.chats.mutations.upsertDoc, {
        repoSlug, path, ref: refValue,
        content: file.content,
        contentHash: file.contentHash,
        byteSize: file.byteSize,
      });
    } catch (err) {
      await ctx.runMutation(internal.chats.mutations.upsertError, {
        repoSlug, path, ref: refValue,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  },
});

export const refreshTypeDefaultDocs = internalAction({
  args: { chatTypeId: v.id("chatTypes") },
  handler: async (ctx, { chatTypeId }) => {
    const chatType = await ctx.runQuery(internal.chats.queries.getChatType, { id: chatTypeId });
    if (!chatType) return;
    for (const docRef of chatType.defaultDocs) {
      await ctx.runAction(internal.chats.docs.refreshDoc, {
        repoSlug: docRef.repoSlug,
        path: docRef.path,
      });
    }
  },
});

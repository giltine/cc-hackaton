/**
 * Public Convex API for batchProposals — the data plane for stampas-inserted
 * pending proposals that the UI can approve or reject. Approval spawns a
 * corresponding batchRun; rejection marks the proposal as rejected.
 */

import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import { authComponent } from "./auth";
import { isOrg, type Org } from "./orgs";

/**
 * Approve a pending batchProposal, spawning a corresponding batchRun.
 * Mirrors the shape of batchRuns enqueued via `batchRuns.enqueueFromCC`.
 */
export const approve = mutation({
  args: { id: v.id("batchProposals") },
  returns: v.id("batchRuns"),
  handler: async (ctx, { id }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) {
      throw new ConvexError({ code: "UNAUTHENTICATED" });
    }

    const proposal = await ctx.db.get(id);
    if (!proposal) {
      throw new Error("Proposal not found");
    }
    if (proposal.status !== "pending") {
      throw new Error(`Cannot approve proposal in status ${proposal.status}`);
    }

    // Validate org
    if (!isOrg(proposal.org)) {
      throw new Error(`Invalid org: ${proposal.org}`);
    }

    // Resolve projectId from org/repo
    const project = await ctx.db
      .query("projects")
      .withIndex("by_org_repo", (q) =>
        q.eq("org", proposal.org as Org).eq("repo", proposal.repo),
      )
      .first();
    if (!project) {
      throw new Error(`Project ${proposal.org}/${proposal.repo} not found`);
    }

    // Build params matching the batchRuns shape
    const params: {
      issues?: number[];
      prNumber?: number;
      chatId?: Id<"chats">;
      messageId?: Id<"messages">;
    } = {
      chatId: proposal.chatId,
      messageId: proposal.messageId,
    };
    if (proposal.issues && proposal.issues.length > 0) {
      params.issues = proposal.issues;
    }
    if (proposal.prNumber !== undefined) {
      params.prNumber = proposal.prNumber;
    }

    // Validate kind before casting
    const validKinds = ["run", "fix", "review"] as const;
    if (!validKinds.includes(proposal.kind as any)) {
      throw new Error(`Invalid kind: ${proposal.kind}`);
    }
    const kind = proposal.kind as "run" | "fix" | "review";

    // Validate kind-specific requirements
    if (kind === "run") {
      if (!proposal.issues || proposal.issues.length === 0) {
        throw new Error("kind 'run' requires non-empty issues array");
      }
    }
    if (kind === "fix" || kind === "review") {
      if (proposal.prNumber === undefined) {
        throw new Error(`kind '${kind}' requires prNumber`);
      }
    }

    // Validate runner before casting
    const validRunners = ["claude", "bob"];
    if (proposal.runner && !validRunners.includes(proposal.runner)) {
      throw new Error(`Invalid runner: ${proposal.runner}`);
    }
    const runner = proposal.runner as "claude" | "bob" | undefined;

    // Insert batchRun matching the shape from batchRuns.enqueueFromCC
    const batchRunId = await ctx.db.insert("batchRuns", {
      projectId: project._id,
      kind,
      params,
      runner,
      spawnedFromChatId: proposal.chatId,
      state: "pending",
      requestedBy: user._id as string,
      requestedFrom: "cc",
      createdAt: Date.now(),
    });

    // Update proposal status
    await ctx.db.patch(id, { status: "spawned", batchRunId });

    // Kick stampas webhook to process the new batchRun
    await ctx.scheduler.runAfter(0, internal.stampas.webhook.kick, {});

    return batchRunId;
  },
});

/**
 * Reject a pending batchProposal. Idempotent — safe to call on already-rejected
 * or non-pending proposals.
 */
export const reject = mutation({
  args: { id: v.id("batchProposals") },
  returns: v.null(),
  handler: async (ctx, { id }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) {
      throw new ConvexError({ code: "UNAUTHENTICATED" });
    }

    const proposal = await ctx.db.get(id);
    if (!proposal || proposal.status !== "pending") {
      return null; // idempotent
    }
    await ctx.db.patch(id, { status: "rejected" });
    return null;
  },
});

/**
 * Fetch all batchProposals for a given message ID. Used by the UI to display
 * proposal cards attached to a chat message.
 */
export const byMessage = query({
  args: { messageId: v.id("messages") },
  handler: async (ctx, { messageId }) => {
    return await ctx.db
      .query("batchProposals")
      .withIndex("by_message", (q) => q.eq("messageId", messageId))
      .collect();
  },
});

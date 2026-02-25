import { internalAction } from "../_generated/server";
import { internal } from "../_generated/api";
import { v } from "convex/values";

function getSourceSystemUrl(sourceSystem: string): string | null {
  const urls: Record<string, string | undefined> = {
    "ardi-crm": process.env.ARDI_CRM_URL,
  };
  return urls[sourceSystem] ?? null;
}

export const pushStatusToSource = internalAction({
  args: {
    issueId: v.id("issues"),
  },
  handler: async (ctx, args) => {
    const issue = await ctx.runQuery(
      internal.cc.pushBackQueries.getIssueForPushBack,
      { id: args.issueId },
    );

    if (!issue) return;
    if (
      issue.source !== "external" ||
      !issue.externalId ||
      !issue.sourceSystem
    )
      return;

    const targetUrl = getSourceSystemUrl(issue.sourceSystem);
    const ccSecret = process.env.CC_SECRET;
    if (!targetUrl || !ccSecret) {
      console.warn(`Push-back: no URL configured for ${issue.sourceSystem}`);
      return;
    }

    const response = await fetch(`${targetUrl}/api/cc/update-issue`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-CC-Secret": ccSecret,
      },
      body: JSON.stringify({
        externalId: issue.externalId,
        status: issue.status,
        priority: issue.priority,
      }),
    }).catch((error) => {
      console.warn("Push-back fetch error:", error);
      return null;
    });

    if (response && !response.ok) {
      const text = await response.text().catch(() => "");
      console.warn(`Push-back failed: ${response.status} ${text}`);
    }
  },
});

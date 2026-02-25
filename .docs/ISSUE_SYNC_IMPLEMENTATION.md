# CC Agent Instructions — Bidirectional Issue Sync

**Date:** February 2026
**Target:** CC (giltine.cc) — Convex + Next.js
**Depends on:** ARDI CRM having its push bugs fixed (see companion ARDI instructions)
**Reference:** ISSUE_SYNC_SPEC.md for full architecture context

---

## 0. Context

CC is a project management / monitoring dashboard. It has its own issues table that holds both **native CC issues** (created directly in CC) and **synced external issues** (pushed from ARDI CRM and other systems). The sync is bidirectional — status/priority changes in CC push back to the source system.

The CC Convex schema already has the issues table with `source`, `sourceSystem`, `externalId` fields. The `handleIssuePush` HTTP action and `receivePush` internal mutation exist but have bugs. This document describes what to fix and what to build.

---

## 1. Fix the Existing Push Receiver

### 1.1 Update `convex/issuePush.ts`

The HTTP action needs to:
1. Keep the `X-CC-Secret` header check (this is correct)
2. Extract `projectSlug` and `moduleSlug` from the body (replacing the current `projectId` expectation)
3. Pass `deletedExternalIds` through to the internal mutation

```typescript
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";

export const handleIssuePush = httpAction(async (ctx, request) => {
  const secret = process.env.CC_SECRET;
  const headerSecret = request.headers.get("X-CC-Secret");

  if (!secret || headerSecret !== secret) {
    return new Response("Unauthorized", { status: 401 });
  }

  const body = await request.json();
  const { sourceSystem, projectSlug, moduleSlug, issues, deletedExternalIds } = body;

  if (!sourceSystem || !projectSlug) {
    return new Response("Bad Request: missing sourceSystem or projectSlug", {
      status: 400,
    });
  }

  await ctx.runMutation(internal.issues.sync.receivePush, {
    sourceSystem,
    projectSlug,
    moduleSlug,
    issues: issues ?? [],
    deletedExternalIds: deletedExternalIds ?? [],
  });

  return new Response(null, { status: 204 });
});
```

### 1.2 Rewrite `convex/issues/sync.ts` — `receivePush`

The internal mutation needs to resolve slugs to IDs and handle soft-deletes.

```typescript
import { internalMutation } from "../_generated/server";
import { v } from "convex/values";
import { lexicalContentValidator } from "../schemas/common";

export const receivePush = internalMutation({
  args: {
    sourceSystem: v.string(),
    projectSlug: v.string(),
    moduleSlug: v.optional(v.string()),
    issues: v.array(
      v.object({
        externalId: v.string(),
        title: v.string(),
        content: v.optional(lexicalContentValidator),
        plainText: v.optional(v.string()),
        status: v.union(
          v.literal("open"),
          v.literal("in_progress"),
          v.literal("resolved"),
          v.literal("closed"),
        ),
        priority: v.union(
          v.literal("low"),
          v.literal("medium"),
          v.literal("high"),
          v.literal("critical"),
        ),
        reportedBy: v.optional(v.string()),
        createdBy: v.string(),
      }),
    ),
    deletedExternalIds: v.optional(v.array(v.string())),
  },
  handler: async (ctx, args) => {
    const now = Date.now();

    // --- Resolve project slug to ID ---
    const project = await ctx.db
      .query("projects")
      .withIndex("by_slug", (q) => q.eq("slug", args.projectSlug))
      .unique();

    if (!project) {
      console.error(`receivePush: unknown project slug "${args.projectSlug}"`);
      return;
    }

    // --- Optionally resolve module slug to ID ---
    let moduleId: undefined | typeof module_._id = undefined;
    if (args.moduleSlug) {
      const module_ = await ctx.db
        .query("modules")
        .withIndex("by_slug", (q) => q.eq("slug", args.moduleSlug))
        .unique();
      if (module_) {
        moduleId = module_._id;
      }
    }

    // --- Upsert issues ---
    for (const issue of args.issues) {
      const existing = await ctx.db
        .query("issues")
        .withIndex("by_external_id", (q) =>
          q.eq("externalId", issue.externalId),
        )
        .unique();

      if (existing) {
        // Update existing — only if incoming data is newer or different
        await ctx.db.patch(existing._id, {
          title: issue.title,
          content: issue.content,
          plainText: issue.plainText,
          status: issue.status,
          priority: issue.priority,
          deletedAtSource: false, // Un-delete if it was previously soft-deleted
          updatedAt: now,
        });
      } else {
        // Create new synced issue
        await ctx.db.insert("issues", {
          projectId: project._id,
          moduleId,
          title: issue.title,
          content: issue.content,
          plainText: issue.plainText,
          status: issue.status,
          priority: issue.priority,
          reportedBy: issue.reportedBy,
          createdBy: issue.createdBy,
          externalId: issue.externalId,
          source: "external",
          sourceSystem: args.sourceSystem,
          deletedAtSource: false,
          createdAt: now,
          updatedAt: now,
        });
      }
    }

    // --- Handle soft-deletes ---
    if (args.deletedExternalIds && args.deletedExternalIds.length > 0) {
      for (const extId of args.deletedExternalIds) {
        const existing = await ctx.db
          .query("issues")
          .withIndex("by_external_id", (q) => q.eq("externalId", extId))
          .unique();

        if (existing) {
          await ctx.db.patch(existing._id, {
            status: "closed",
            deletedAtSource: true,
            updatedAt: now,
          });
        }
      }
    }

    // --- Update sync state ---
    const syncState = await ctx.db
      .query("issueSyncState")
      .withIndex("by_source", (q) => q.eq("sourceSystem", args.sourceSystem))
      .unique();

    if (syncState) {
      await ctx.db.patch(syncState._id, {
        lastPushReceivedAt: now,
        syncStatus: "ok",
        updatedAt: now,
      });
    } else {
      await ctx.db.insert("issueSyncState", {
        sourceSystem: args.sourceSystem,
        lastSyncedAt: 0,
        lastPushReceivedAt: now,
        syncStatus: "ok",
        createdAt: now,
        updatedAt: now,
      });
    }
  },
});
```

**Note:** The `moduleId` type resolution — you'll need to handle the typing properly. The pattern `let moduleId = undefined; if (module_) moduleId = module_._id;` works. Adjust for your TypeScript strictness.

---

## 2. Schema Update

### 2.1 Add `deletedAtSource` to Issues

In `convex/schema.ts`, add to the issues table:

```typescript
deletedAtSource: v.optional(v.boolean()),
```

This goes alongside the existing `source`, `sourceSystem`, `externalId` fields.

---

## 3. Push-Back: CC → ARDI

When a user changes the status or priority of a **synced** issue in CC, push that change back to the source system.

### 3.1 Create Push-Back Action

Create `convex/cc/pushBack.ts`:

```typescript
import { internalAction } from "../_generated/server";
import { internal } from "../_generated/api";
import { v } from "convex/values";

// Map sourceSystem to base URL
// In production, these should be environment variables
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
    const issue = await ctx.runQuery(internal.cc.pushBackQueries.getIssueForPushBack, {
      id: args.issueId,
    });

    if (!issue) return;
    if (issue.source !== "external" || !issue.externalId || !issue.sourceSystem) return;

    const targetUrl = getSourceSystemUrl(issue.sourceSystem);
    const ccSecret = process.env.CC_SECRET;
    if (!targetUrl || !ccSecret) {
      console.warn(`Push-back: no URL configured for ${issue.sourceSystem}`);
      return;
    }

    try {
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
      });

      if (!response.ok) {
        console.warn(`Push-back failed: ${response.status} ${await response.text()}`);
      }
    } catch (error) {
      console.warn("Push-back error:", error);
    }
  },
});
```

Create `convex/cc/pushBackQueries.ts`:

```typescript
import { internalQuery } from "../_generated/server";
import { v } from "convex/values";

export const getIssueForPushBack = internalQuery({
  args: { id: v.id("issues") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.id);
  },
});
```

### 3.2 Trigger Push-Back from Issue Mutations

In CC's `convex/issues/mutations.ts`, modify `update` and `updateStatus`:

When `status` or `priority` changes on an issue where `source === "external"`, schedule the push-back:

```typescript
// In the update mutation handler, after patching:
const updatedIssue = await ctx.db.get(id);
if (updatedIssue?.source === "external" && (args.status !== undefined || args.priority !== undefined)) {
  await ctx.scheduler.runAfter(0, internal.cc.pushBack.pushStatusToSource, {
    issueId: id,
  });
}
```

Same pattern in `updateStatus`:

```typescript
// After patching status:
const issue = await ctx.db.get(args.id);
if (issue?.source === "external") {
  await ctx.scheduler.runAfter(0, internal.cc.pushBack.pushStatusToSource, {
    issueId: args.id,
  });
}
```

---

## 4. Environment Variables

Add to CC's environment:

```env
ARDI_CRM_URL=<ARDI CRM's Convex HTTP Actions URL>
```

This is the base URL used for push-back calls. It should be the Convex site URL for ARDI CRM (the same domain where `/api/cc/update-issue` will be served).

`CC_SECRET` already exists and is shared between both systems.

---

## 5. Frontend Changes

### 5.1 Source Badge Component

Create a small component for displaying the issue source:

```typescript
// lib/components/features/issues/IssueSourceBadge.tsx
import { Badge } from "@/lib/components/shadcn/badge";

interface IssueSourceBadgeProps {
  source: "cc" | "external";
  sourceSystem?: string;
  deletedAtSource?: boolean;
}

export function IssueSourceBadge({ source, sourceSystem, deletedAtSource }: IssueSourceBadgeProps) {
  if (source === "cc") return null; // No badge for native issues

  const label = sourceSystem === "ardi-crm" ? "ARDI CRM" : sourceSystem ?? "External";

  return (
    <div className="flex items-center gap-1">
      <Badge variant="outline" className="text-xs">
        {label}
      </Badge>
      {deletedAtSource && (
        <Badge variant="destructive" className="text-xs">
          Deleted at source
        </Badge>
      )}
    </div>
  );
}
```

### 5.2 Wire Up the Issues Page

`/app/in/projects/[projectSlug]/issues/page.tsx` should:

```typescript
import { AdminPageWrapper } from "@/lib/components";
import { IssueList, IssueFilterTabs, IssueCreateDialog, IssueSortToggle } from "@/lib/components/features/issues";

export default async function IssuesPage({
  params,
}: {
  params: Promise<{ projectSlug: string }>;
}) {
  const { projectSlug } = await params;

  return (
    <AdminPageWrapper>
      <div className="p-4 space-y-4">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <IssueFilterTabs />
          <div className="flex items-center gap-2">
            <IssueSortToggle />
            <IssueCreateDialog projectSlug={projectSlug} />
          </div>
        </div>
        <IssueList projectSlug={projectSlug} />
      </div>
    </AdminPageWrapper>
  );
}
```

The `IssueList` and `IssueCreateDialog` components need to accept `projectSlug` as a prop and resolve it to a `projectId` for queries/mutations. The simplest approach: add a query that resolves slug → project, and use it at the page level or in each component.

### 5.3 IssueList Updates

The `IssueList` component needs to:
1. Query issues by `projectId` (from resolved slug) instead of globally
2. Show the `IssueSourceBadge` next to each issue title
3. Visually dim issues where `deletedAtSource === true`

### 5.4 IssueFormDialog Updates

For the create flow:
- Accept `projectSlug` prop
- Resolve to `projectId` internally
- Set `source: "cc"` when creating
- Set `createdBy` from authenticated user (already partially there with `currentUser`)

For the edit flow on synced issues:
- Title and description should be read-only (or show a warning)
- Status and priority remain editable (changes trigger push-back automatically via the mutation)

---

## 6. Reconciliation Cron (Future — Phase F)

This is lower priority since the push mechanism covers the happy path. Build it after Phases A-E are stable.

The cron calls ARDI's `/api/cc/issues?since={lastSyncTimestamp}`, processes the response through the same upsert logic as `receivePush`, and updates the sync timestamp.

---

## 7. Execution Checklist

- [ ] Add `deletedAtSource: v.optional(v.boolean())` to issues schema
- [ ] Rewrite `convex/issuePush.ts` (HTTP action) with slug-based routing
- [ ] Rewrite `convex/issues/sync.ts` `receivePush` with slug resolution + soft-delete
- [ ] Create `convex/cc/pushBack.ts` and `convex/cc/pushBackQueries.ts`
- [ ] Modify `convex/issues/mutations.ts` to trigger push-back on external issue status/priority changes
- [ ] Add `ARDI_CRM_URL` environment variable
- [ ] Create `IssueSourceBadge` component
- [ ] Wire up `/projects/[slug]/issues` page
- [ ] Update `IssueList` to query by project and show source badges
- [ ] Update `IssueCreateDialog` to accept projectSlug and set source/createdBy

---

## 8. Files to Create/Modify

### New Files
```
convex/cc/pushBack.ts               — Push-back action (CC → ARDI)
convex/cc/pushBackQueries.ts        — Internal query for push-back
lib/components/features/issues/IssueSourceBadge.tsx  — Source badge UI
```

### Modified Files
```
convex/schema.ts                     — Add deletedAtSource to issues
convex/issuePush.ts                  — Rewrite HTTP action
convex/issues/sync.ts                — Rewrite receivePush
convex/issues/mutations.ts           — Add push-back triggers to update/updateStatus
app/in/projects/[projectSlug]/issues/page.tsx  — Wire up issues list page
lib/components/features/issues/IssueList.tsx   — Project-scoped query + source badges
lib/components/features/issues/IssueFormDialog.tsx — projectSlug prop + source-aware editing
lib/components/features/issues/index.ts — Export IssueSourceBadge
```

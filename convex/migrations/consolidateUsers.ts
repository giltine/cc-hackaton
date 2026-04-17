/**
 * ONE-TIME MIGRATION — giltine/cc#25.
 * Run once after deploy: `npx convex run migrations/consolidateUsers:run`.
 * Idempotent; re-running is a no-op once `users` is empty.
 *
 * The legacy `users` table was dropped from `convex/schema.ts`; Convex
 * preserves orphaned rows, so this mutation reads them back through an
 * `any` cast and drains the table.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */

import { internalMutation } from "../_generated/server";
import { components } from "../_generated/api";
import { v } from "convex/values";

type LegacyUserRow = {
  _id: string;
  keycloakSub?: string;
  telegramChatId?: number;
  displayName: string;
  createdAt: number;
};

async function resolveByKeycloakSub(
  ctx: any,
  sub: string,
): Promise<string | null> {
  const account = await ctx.runQuery(components.betterAuth.adapter.findOne, {
    model: "account",
    where: [
      { field: "providerId", value: "keycloak" },
      { field: "accountId", value: sub },
    ],
  });
  return account ? ((account as { userId: string }).userId ?? null) : null;
}

async function createBetterAuthUser(
  ctx: any,
  args: { name: string; email: string; createdAt: number },
): Promise<string> {
  const created = (await ctx.runMutation(
    components.betterAuth.adapter.create,
    {
      input: {
        model: "user",
        data: {
          name: args.name,
          email: args.email,
          emailVerified: false,
          createdAt: args.createdAt,
          updatedAt: args.createdAt,
        },
      },
    },
  )) as { _id: string };
  return created._id;
}

export const run = internalMutation({
  args: {},
  returns: v.object({
    usersProcessed: v.number(),
    batchRunsRewritten: v.number(),
    telegramIdentitiesCreated: v.number(),
    usersDeleted: v.number(),
    unresolvedKeycloakSubs: v.array(v.string()),
  }),
  handler: async (ctx) => {
    const db: any = ctx.db;
    const legacy: LegacyUserRow[] = await db.query("users").collect();

    const idMap = new Map<string, string>(); // old users._id -> better-auth user._id
    const unresolvedKeycloakSubs: string[] = [];
    let telegramIdentitiesCreated = 0;

    for (const row of legacy) {
      let newUserId: string | null = null;

      if (row.keycloakSub) {
        newUserId = await resolveByKeycloakSub(ctx, row.keycloakSub);
        if (!newUserId) {
          // Keycloak sub recorded but no matching better-auth account —
          // the user never actually signed in via Keycloak on the new
          // stack. Fall through to synthetic-user creation so their
          // batchRuns still resolve.
          unresolvedKeycloakSubs.push(row.keycloakSub);
        }
      }

      if (!newUserId && row.telegramChatId !== undefined) {
        // If stampas handled a Telegram message between deploy and this
        // migration running, `telegramIdentitiesEnsure` already created a
        // better-auth user with the same synthetic email pattern we'd use
        // below. Reuse that identity to avoid a unique-email collision and
        // to keep the identity from being split across two users.
        const existingIdentity = await ctx.db
          .query("telegramIdentities")
          .withIndex("by_telegram", (q) =>
            q.eq("telegramChatId", row.telegramChatId as number),
          )
          .first();
        if (existingIdentity) newUserId = existingIdentity.userId;
      }

      if (!newUserId) {
        const syntheticEmail = row.telegramChatId
          ? `telegram-${row.telegramChatId}@telegram.cc.giltine.internal`
          : `legacy-${row._id}@cc.giltine.internal`;
        newUserId = await createBetterAuthUser(ctx, {
          name: row.displayName,
          email: syntheticEmail,
          createdAt: row.createdAt,
        });
      }

      idMap.set(row._id, newUserId);

      if (row.telegramChatId !== undefined) {
        const existing = await ctx.db
          .query("telegramIdentities")
          .withIndex("by_telegram", (q) =>
            q.eq("telegramChatId", row.telegramChatId as number),
          )
          .first();
        if (!existing) {
          await ctx.db.insert("telegramIdentities", {
            userId: newUserId,
            telegramChatId: row.telegramChatId,
            createdAt: row.createdAt,
          });
          telegramIdentitiesCreated += 1;
        }
      }
    }

    let batchRunsRewritten = 0;
    const allBatchRuns = await ctx.db.query("batchRuns").collect();
    for (const batchRun of allBatchRuns) {
      const mapped = idMap.get(batchRun.requestedBy);
      if (mapped && mapped !== batchRun.requestedBy) {
        await ctx.db.patch(batchRun._id, { requestedBy: mapped });
        batchRunsRewritten += 1;
      }
    }

    // Drop legacy rows last so a mid-run crash can be resumed safely.
    let usersDeleted = 0;
    for (const row of legacy) {
      await db.delete(row._id);
      usersDeleted += 1;
    }

    return {
      usersProcessed: legacy.length,
      batchRunsRewritten,
      telegramIdentitiesCreated,
      usersDeleted,
      unresolvedKeycloakSubs,
    };
  },
});

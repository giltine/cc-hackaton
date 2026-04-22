/**
 * Seeded system users. Run once after deploy:
 *   bunx convex run systemUsers:seedAutoDeployUser
 *
 * The auto-deploy user is intentionally not added to any
 * `orgMembership` so it stays out of org-scoped user listings.
 */

import { v } from "convex/values";
import { internalMutation } from "./_generated/server";
import { components } from "./_generated/api";

const AUTO_DEPLOY_USER_EMAIL = "auto-deploy@system.cc.giltine.internal";

export const seedAutoDeployUser = internalMutation({
  args: {},
  returns: v.string(),
  handler: async (ctx) => {
    const existing = await ctx.runQuery(
      components.betterAuth.adapter.findOne,
      {
        model: "user",
        where: [{ field: "email", value: AUTO_DEPLOY_USER_EMAIL }],
      },
    );
    if (existing) return (existing as { _id: string })._id;

    const now = Date.now();
    const created = (await ctx.runMutation(
      components.betterAuth.adapter.create,
      {
        input: {
          model: "user",
          data: {
            name: "Auto-deploy (system)",
            email: AUTO_DEPLOY_USER_EMAIL,
            emailVerified: true,
            createdAt: now,
            updatedAt: now,
          },
        },
      },
    )) as { _id: string };

    return created._id;
  },
});

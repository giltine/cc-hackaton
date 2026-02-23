import { createClient, type GenericCtx } from "@convex-dev/better-auth";
import { convex } from "@convex-dev/better-auth/plugins";
import { components } from "./_generated/api";
import type { DataModel } from "./_generated/dataModel";
import { query } from "./_generated/server";
import type { GenericMutationCtx } from "convex/server";
import { betterAuth } from "better-auth/minimal";
import { genericOAuth, keycloak, admin } from "better-auth/plugins";
import authSchema from "./betterAuth/schema";
import authConfig from "./auth.config";

const siteUrl = process.env.SITE_URL!;

export const authComponent = createClient<DataModel, typeof authSchema>(
  components.betterAuth,
  {
    local: {
      schema: authSchema,
    },
  },
);

function decodeJWTPayload(token: string): Record<string, unknown> | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const payload = JSON.parse(atob(parts[1]));
    return payload;
  } catch {
    return null;
  }
}

function resolveKeycloakRole(accessToken: string): string {
  const payload = decodeJWTPayload(accessToken);
  const roles: string[] =
    (payload?.realm_access as { roles?: string[] })?.roles ?? [];

  if (roles.includes("dev")) return "dev";
  if (roles.includes("admin")) return "admin";
  return "user";
}

export const createAuth = (ctx: GenericCtx<DataModel>) => {
  const syncKeycloakRole = async (account: {
    providerId: string;
    accessToken?: string | null;
    userId: string;
  }) => {
    if (account.providerId !== "keycloak" || !account.accessToken) return;

    const role = resolveKeycloakRole(account.accessToken);

    // ctx is always a mutation/action context when databaseHooks fire
    await (ctx as unknown as GenericMutationCtx<DataModel>).runMutation(
      components.betterAuth.adapter.updateOne,
      {
        input: {
          model: "user",
          where: [{ field: "_id", value: account.userId }],
          update: { role },
        },
      },
    );
  };

  return betterAuth({
    baseURL: siteUrl,
    database: authComponent.adapter(ctx),
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: false,
    },
    databaseHooks: {
      account: {
        create: { after: syncKeycloakRole },
        update: { after: syncKeycloakRole },
      },
    },
    plugins: [
      // The Convex plugin is required for Convex compatibility
      convex({ authConfig }),
      genericOAuth({
        config: [
          keycloak({
            clientId: process.env.AUTH_KEYCLOAK_ID!,
            clientSecret: process.env.AUTH_KEYCLOAK_SECRET!,
            issuer: process.env.AUTH_KEYCLOAK_ISSUER!,
          }),
        ],
      }),
      admin(),
    ],
  });
};

export const getCurrentUser = query({
  args: {},
  handler: async (ctx) => {
    return authComponent.safeGetAuthUser(ctx);
  },
});

// Get the Keycloak id_token for federated logout
export const getKeycloakIdToken = query({
  args: {},
  handler: async (ctx) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) return null;

    const account = await ctx.runQuery(components.betterAuth.adapter.findOne, {
      model: "account",
      where: [
        { field: "userId", value: user._id as string },
        { field: "providerId", value: "keycloak" },
      ],
    });

    if (!account) return null;

    return (account as { idToken?: string }).idToken ?? null;
  },
});

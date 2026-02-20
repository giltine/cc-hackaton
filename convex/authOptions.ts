import {
  anonymous,
  bearer,
  emailOTP,
  genericOAuth,
  jwt,
  keycloak,
  magicLink,
  oidcProvider,
  oneTap,
  oneTimeToken,
  phoneNumber,
  twoFactor,
  username,
  admin,
} from "better-auth/plugins";
import { passkey } from "@better-auth/passkey";
import { convex } from "@convex-dev/better-auth/plugins";
import type { BetterAuthOptions } from "better-auth";

export const createAuthOptions = (): BetterAuthOptions =>
  ({
    rateLimit: {
      storage: "database",
    },
    plugins: [
      twoFactor(),
      anonymous(),
      username(),
      phoneNumber(),
      magicLink({ sendMagicLink: async () => {} }),
      emailOTP({ sendVerificationOTP: async () => {} }),
      passkey(),
      genericOAuth({
        config: [
          keycloak({
            clientId: process.env.AUTH_KEYCLOAK_ID ?? "",
            clientSecret: process.env.AUTH_KEYCLOAK_SECRET ?? "",
            issuer: process.env.AUTH_KEYCLOAK_ISSUER ?? "",
          }),
        ],
      }),
      oneTap(),
      oidcProvider({ loginPage: "/login" }),
      bearer(),
      oneTimeToken(),
      jwt(),
      convex({
        authConfig: { providers: [{ applicationID: "convex", domain: "" }] },
      }),
      admin(),
    ],
  }) as BetterAuthOptions;

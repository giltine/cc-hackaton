# Keycloak Role Sync

Keycloak realm roles are synced to the Better Auth `role` field on the user table on every sign-in (both initial and subsequent).

## How it works

1. User signs in via Keycloak OAuth
2. Better Auth's `databaseHooks` fire on `account.create` (first sign-up) and `account.update` (subsequent logins — tokens are refreshed by default via `updateAccountOnSignIn`)
3. The hook decodes the Keycloak access token and reads `realm_access.roles`
4. The user's `role` field is updated based on the priority mapping below

## Role mapping

Priority: `dev` > `admin` > `user`

| Keycloak realm roles         | Better Auth `role` |
|-----------------------------|--------------------|
| includes `dev`              | `"dev"`            |
| includes `admin` (no `dev`) | `"admin"`          |
| anything else               | `"user"`           |

If a user has both `admin` and `dev` realm roles, they get `"dev"` (highest privilege).

## Files

- `convex/auth.ts` — `databaseHooks` with `syncKeycloakRole`, `decodeJWTPayload`, `resolveKeycloakRole`

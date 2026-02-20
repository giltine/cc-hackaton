#!/usr/bin/env bash
set -euo pipefail

ENV_FILE=".env.local"

if [ ! -f "$ENV_FILE" ]; then
  echo "Error: $ENV_FILE not found. Copy .env.local.example to .env.local and fill in your values first."
  exit 1
fi

get_env() {
  local val
  val=$(grep "^${1}=" "$ENV_FILE" | head -1 | cut -d '=' -f2-)
  if [ -z "$val" ]; then
    echo "Error: $1 is not set in $ENV_FILE"
    exit 1
  fi
  echo "$val"
}

AUTH_KEYCLOAK_ID=$(get_env AUTH_KEYCLOAK_ID)
AUTH_KEYCLOAK_ISSUER=$(get_env AUTH_KEYCLOAK_ISSUER)
AUTH_KEYCLOAK_SECRET=$(get_env AUTH_KEYCLOAK_SECRET)
SITE_URL=$(get_env NEXT_PUBLIC_SITE_URL)
CONVEX_AUTH_ADAPTER_SECRET=$(get_env CONVEX_AUTH_ADAPTER_SECRET)

BETTER_AUTH_SECRET=$(openssl rand -base64 32)

echo "Setting Convex environment variables..."

bunx convex env set AUTH_KEYCLOAK_ID="$AUTH_KEYCLOAK_ID"
bunx convex env set AUTH_KEYCLOAK_ISSUER="$AUTH_KEYCLOAK_ISSUER"
bunx convex env set AUTH_KEYCLOAK_SECRET="$AUTH_KEYCLOAK_SECRET"
bunx convex env set SITE_URL="$SITE_URL"
bunx convex env set CONVEX_AUTH_ADAPTER_SECRET="$CONVEX_AUTH_ADAPTER_SECRET"
bunx convex env set BETTER_AUTH_SECRET="$BETTER_AUTH_SECRET"

echo "Done. All Convex environment variables have been set."

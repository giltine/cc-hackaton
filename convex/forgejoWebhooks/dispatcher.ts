/**
 * Registry of Forgejo webhook event handlers. Adding a new event type is
 * a new handler file plus one entry here — no changes to `http.ts`.
 *
 * Each entry maps the exact value of the `X-Forgejo-Event` header to an
 * internal mutation that accepts `{ payload: v.any() }`. The HTTP action
 * dispatches by string match; anything not in this map is a no-op.
 */

import type { FunctionReference } from "convex/server";
import { internal } from "../_generated/api";

type WebhookHandler = FunctionReference<
  "mutation",
  "internal",
  { payload: unknown },
  null
>;

export const WEBHOOK_HANDLERS: Record<string, WebhookHandler> = {
  pull_request: internal.forgejoWebhooks.pullRequest.handlePullRequestEvent,
};

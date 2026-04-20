/**
 * HTTP action that ingests Forgejo org-level webhooks.
 *
 *   1. Verifies HMAC-SHA256 against `FORGEJO_WEBHOOK_SECRET`. Accepts
 *      either `X-Forgejo-Signature` (raw hex) or `X-Hub-Signature-256`
 *      (`sha256=<hex>`) — Forgejo sends both, GitHub compatibility makes
 *      the latter useful for future cross-wiring. Invalid/missing
 *      signature → 401.
 *   2. Reads `X-Forgejo-Event` and looks it up in `WEBHOOK_HANDLERS`.
 *      Unknown event → 204 + log (Forgejo retries on 4xx, and unknown
 *      events are the norm when an org webhook delivers every event
 *      type but we only handle a few).
 *   3. Parses the JSON body and invokes the handler as an internal
 *      mutation. Same dispatch pattern as `convex/stampas/routes.ts`.
 *
 * Auth for this route is purely the HMAC — it is NOT better-auth gated.
 */

import { httpAction } from "../_generated/server";
import { WEBHOOK_HANDLERS } from "./dispatcher";

function hexToBytes(hex: string): Uint8Array | null {
  if (hex.length === 0 || hex.length % 2 !== 0) return null;
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    const byte = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    if (Number.isNaN(byte)) return null;
    bytes[i] = byte;
  }
  return bytes;
}

function extractSignatureHex(req: Request): string | null {
  // Forgejo's native header is raw hex, no prefix.
  const forgejo = req.headers.get("X-Forgejo-Signature");
  if (forgejo) return forgejo.trim();

  // GitHub-compat alias, always "sha256=<hex>".
  const hub = req.headers.get("X-Hub-Signature-256");
  if (hub && hub.startsWith("sha256=")) return hub.slice("sha256=".length).trim();

  return null;
}

// crypto.subtle.verify performs the HMAC and comparison in one call;
// the comparison itself is timing-safe by construction.
async function verifyHmacSha256(
  secret: string,
  body: string,
  signatureHex: string,
): Promise<boolean> {
  const signature = hexToBytes(signatureHex);
  if (!signature) return false;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret) as BufferSource,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  return await crypto.subtle.verify(
    "HMAC",
    key,
    signature as BufferSource,
    encoder.encode(body) as BufferSource,
  );
}

export const forgejoWebhook = httpAction(async (ctx, req) => {
  const secret = process.env.FORGEJO_WEBHOOK_SECRET;
  if (!secret) {
    // Fail closed — an unconfigured secret must not be treated as "skip auth".
    return new Response("FORGEJO_WEBHOOK_SECRET not configured", {
      status: 500,
    });
  }

  const body = await req.text();

  const signatureHex = extractSignatureHex(req);
  if (!signatureHex) {
    return new Response("missing signature", { status: 401 });
  }

  const valid = await verifyHmacSha256(secret, body, signatureHex);
  if (!valid) {
    return new Response("invalid signature", { status: 401 });
  }

  const event = req.headers.get("X-Forgejo-Event") ?? "";
  const handler = WEBHOOK_HANDLERS[event];
  if (!handler) {
    console.log(`Forgejo webhook: ignoring unhandled event "${event}"`);
    return new Response(null, { status: 204 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(body);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return new Response(`invalid JSON body: ${message}`, { status: 400 });
  }

  await ctx.runMutation(handler, { payload });
  return new Response(null, { status: 204 });
});

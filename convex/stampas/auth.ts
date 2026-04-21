/**
 * Authentication helper for /api/stampas/* HTTP routes.
 *
 * Validates the `X-CC-Secret` header against `STAMPAS_API_SECRET` using a
 * constant-time comparison. Missing header, missing env var, and mismatched
 * header are all surfaced identically as 401 — no leaking whether the env
 * var is configured.
 *
 * See docs/stampas-http-api.md Section 1 for the full design.
 */

/**
 * Header name for the shared-secret auth scheme between cc and stampas.
 * Used on both the inbound side (`withStampasAuth` below) and the outbound
 * cc → stampas `/notify` kick (`convex/stampas/webhook.ts`) so a single
 * constant covers the symmetric scheme.
 */
export const STAMPAS_SECRET_HEADER = "X-CC-Secret";

function timingSafeEqual(a: string, b: string): boolean {
  // Walk the longer string to keep the compare time proportional to the
  // presented input rather than short-circuiting on a length mismatch,
  // which would otherwise leak the expected length.
  const len = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < len; i++) {
    const ca = i < a.length ? a.charCodeAt(i) : 0;
    const cb = i < b.length ? b.charCodeAt(i) : 0;
    diff |= ca ^ cb;
  }
  return diff === 0;
}

function unauthorized(): Response {
  return new Response(JSON.stringify({ error: "unauthorized" }), {
    status: 401,
    headers: { "Content-Type": "application/json" },
  });
}

/**
 * Returns a 401 response if the caller is not authenticated, or `null` if
 * the request should proceed. Route handlers call this first and return
 * immediately on a non-null result.
 */
export function withStampasAuth(req: Request): Response | null {
  const presented = req.headers.get(STAMPAS_SECRET_HEADER) ?? "";
  const expected = process.env.STAMPAS_API_SECRET ?? "";
  if (expected === "") return unauthorized();
  if (!timingSafeEqual(presented, expected)) return unauthorized();
  return null;
}

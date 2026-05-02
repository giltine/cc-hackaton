/**
 * HTTP route handlers for /api/stampas/*. See docs/stampas-http-api.md
 * Section 2 for the request/response shapes and Section 3 for the design
 * rationale.
 *
 * Each handler:
 *   1. Checks X-CC-Secret via withStampasAuth; returns 401 on mismatch.
 *   2. Parses the JSON body (delegating validation to the internal
 *      function's v.object validator).
 *   3. Dispatches to the matching internal query/mutation.
 *   4. Wraps the result in the response JSON shape specified in Section 2.
 *   5. Converts validator errors to 400 and any other exception to 500.
 */

import { httpAction, type ActionCtx } from "../_generated/server";
import { internal } from "../_generated/api";
import { withStampasAuth } from "./auth";

const JSON_HEADERS = { "Content-Type": "application/json" } as const;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}

// Convex self-hosted surfaces validator failures as plain Errors whose
// message begins with one of these prefixes. No public typed error class is
// exported, so substring matching is the least-bad option; accept the
// brittleness in exchange for distinguishing 400 (caller bug) from 500
// (server bug).
function isValidatorError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const msg = err.message;
  return (
    msg.includes("ArgumentValidationError") ||
    msg.includes("Validator error") ||
    msg.includes("Could not parse arguments")
  );
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

async function readJsonBody(req: Request): Promise<unknown> {
  const text = await req.text();
  return text.length === 0 ? {} : JSON.parse(text);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type FnRef = any;
type Runner = (ctx: ActionCtx, ref: FnRef, args: unknown) => Promise<unknown>;

function route(
  kind: "query" | "mutation",
  fnRef: FnRef,
  shape: (result: unknown) => Record<string, unknown>,
) {
  const runner: Runner =
    kind === "query"
      ? (ctx, ref, args) => ctx.runQuery(ref, args)
      : (ctx, ref, args) => ctx.runMutation(ref, args);

  return httpAction(async (ctx, req) => {
    const unauth = withStampasAuth(req);
    if (unauth) return unauth;

    let args: unknown;
    try {
      args = await readJsonBody(req);
    } catch (err) {
      return jsonResponse(
        { error: "validation", details: `invalid JSON body: ${errorMessage(err)}` },
        400,
      );
    }

    try {
      const result = await runner(ctx, fnRef, args);
      return jsonResponse(shape(result));
    } catch (err) {
      if (isValidatorError(err)) {
        return jsonResponse(
          { error: "validation", details: errorMessage(err) },
          400,
        );
      }
      return jsonResponse(
        { error: "internal", message: errorMessage(err) },
        500,
      );
    }
  });
}

export const ping = httpAction(async (_ctx, req) => {
  const unauth = withStampasAuth(req);
  if (unauth) return unauth;
  return jsonResponse({ ok: true });
});

export const projectsGetById = route(
  "query",
  internal.stampas.internal.projectsGetById,
  (project) => ({ project }),
);

export const batchRunsListPending = route(
  "query",
  internal.stampas.internal.batchRunsListPending,
  (runs) => ({ runs }),
);

export const batchRunsListStuckForExecutor = route(
  "query",
  internal.stampas.internal.batchRunsListStuckForExecutor,
  (runs) => ({ runs }),
);

export const projectsEnsureByOrgRepo = route(
  "mutation",
  internal.stampas.internal.projectsEnsureByOrgRepo,
  (id) => ({ id }),
);

export const telegramIdentitiesEnsure = route(
  "mutation",
  internal.stampas.internal.telegramIdentitiesEnsure,
  (id) => ({ id }),
);

export const batchRunsEnqueue = route(
  "mutation",
  internal.stampas.internal.batchRunsEnqueue,
  (id) => ({ id }),
);

export const batchRunsHalt = route(
  "mutation",
  internal.stampas.internal.batchRunsHalt,
  (halted) => ({ halted }),
);

export const batchRunsClaim = route(
  "mutation",
  internal.stampas.internal.batchRunsClaim,
  (claimed) => ({ claimed }),
);

export const batchRunsMarkRunning = route(
  "mutation",
  internal.stampas.internal.batchRunsMarkRunning,
  () => ({ ok: true }),
);

export const batchRunsComplete = route(
  "mutation",
  internal.stampas.internal.batchRunsComplete,
  () => ({ ok: true }),
);

export const runLogsAppend = route(
  "mutation",
  internal.stampas.internal.runLogsAppend,
  () => ({ ok: true }),
);

export const notificationsListUndelivered = route(
  "query",
  internal.stampas.internal.notificationsListUndelivered,
  (notifications) => ({ notifications }),
);

export const notificationsMarkDelivered = route(
  "mutation",
  internal.stampas.internal.notificationsMarkDelivered,
  () => ({ ok: true }),
);

export const environmentsGetById = route(
  "query",
  internal.stampas.internal.environmentsGetById,
  (environment) => ({ environment }),
);

export const environmentsRecordDeploy = route(
  "mutation",
  internal.stampas.internal.environmentsRecordDeploy,
  () => ({ ok: true }),
);

export const environmentsRecordProvision = route(
  "mutation",
  internal.stampas.internal.environmentsRecordProvision,
  () => ({ ok: true }),
);



export const chatsGetDispatch = httpAction(async (ctx, req) => {
  const unauth = withStampasAuth(req);
  if (unauth) return unauth;

  const url = new URL(req.url);
  const chatId = url.searchParams.get("chatId");
  if (!chatId) {
    return jsonResponse(
      { error: "validation", details: "chatId query parameter required" },
      400,
    );
  }

  try {
    const result = await ctx.runQuery(internal.stampas.internal.chatsGetDispatch, {
      chatId: chatId as any,
    });
    return jsonResponse(result);
  } catch (err) {
    if (isValidatorError(err)) {
      return jsonResponse(
        { error: "validation", details: errorMessage(err) },
        400,
      );
    }
    return jsonResponse(
      { error: "internal", message: errorMessage(err) },
      500,
    );
  }
});

export const chatsPostAssistantMessage = route(
  "mutation",
  internal.stampas.internal.chatsPostAssistantMessage,
  (messageId) => ({ messageId }),
);

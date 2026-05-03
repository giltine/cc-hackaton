import { httpRouter, type PublicHttpAction } from "convex/server";
import { authComponent, createAuth } from "./auth";
import { forgejoWebhook } from "./forgejoWebhooks/http";
import * as stampas from "./stampas/routes";

const http = httpRouter();

authComponent.registerRoutes(http, createAuth);

http.route({
  path: "/api/forgejo/webhook",
  method: "POST",
  handler: forgejoWebhook,
});

const stampasRoutes: Array<[string, PublicHttpAction]> = [
  ["/api/stampas/ping", stampas.ping],
  ["/api/stampas/projects/get-by-id", stampas.projectsGetById],
  ["/api/stampas/projects/ensure-by-org-repo", stampas.projectsEnsureByOrgRepo],
  ["/api/stampas/telegram-identities/ensure", stampas.telegramIdentitiesEnsure],
  ["/api/stampas/batch-runs/list-pending", stampas.batchRunsListPending],
  [
    "/api/stampas/batch-runs/list-stuck-for-executor",
    stampas.batchRunsListStuckForExecutor,
  ],
  ["/api/stampas/batch-runs/claim", stampas.batchRunsClaim],
  ["/api/stampas/batch-runs/mark-running", stampas.batchRunsMarkRunning],
  ["/api/stampas/batch-runs/complete", stampas.batchRunsComplete],
  ["/api/stampas/batch-runs/enqueue", stampas.batchRunsEnqueue],
  ["/api/stampas/batch-runs/halt", stampas.batchRunsHalt],
  ["/api/stampas/batch-proposals/create", stampas.batchProposalsCreate],
  ["/api/stampas/run-logs/append", stampas.runLogsAppend],
  [
    "/api/stampas/notifications/list-undelivered",
    stampas.notificationsListUndelivered,
  ],
  [
    "/api/stampas/notifications/mark-delivered",
    stampas.notificationsMarkDelivered,
  ],
  ["/api/stampas/environments/get-by-id", stampas.environmentsGetById],
  ["/api/stampas/environments/record-deploy", stampas.environmentsRecordDeploy],
  [
    "/api/stampas/environments/record-provision",
    stampas.environmentsRecordProvision,
  ],
  ["/api/stampas/chats/dispatch", stampas.chatsGetDispatch],
  ["/api/stampas/chats/assistant-message", stampas.chatsPostAssistantMessage],
];

for (const [path, handler] of stampasRoutes) {
  http.route({ path, method: "POST", handler });
}

export default http;

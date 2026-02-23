import { httpRouter } from "convex/server";
import { authComponent, createAuth } from "./auth";
import { handleHealthPush } from "./healthPush";
import { handleIssuePush } from "./issuePush";

const http = httpRouter();

authComponent.registerRoutes(http, createAuth);

http.route({
  path: "/api/health-push",
  method: "POST",
  handler: handleHealthPush,
});

http.route({
  path: "/api/issues/push",
  method: "POST",
  handler: handleIssuePush,
});

export default http;

import { httpRouter } from "convex/server";
import { authComponent, createAuth } from "./auth";
import { handleHealthPush } from "./healthPush";

const http = httpRouter();

authComponent.registerRoutes(http, createAuth);

http.route({
  path: "/api/health-push",
  method: "POST",
  handler: handleHealthPush,
});

export default http;

import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";

export const handleIssuePush = httpAction(async (ctx, request) => {
  const secret = process.env.CC_SECRET;
  const headerSecret = request.headers.get("X-CC-Secret");

  if (!secret || headerSecret !== secret) {
    return new Response("Unauthorized", { status: 401 });
  }

  const body = await request.json();

  const { sourceSystem, issues, projectId, moduleId } = body;

  if (!sourceSystem || !Array.isArray(issues) || !projectId) {
    return new Response("Bad Request: missing sourceSystem, issues, or projectId", {
      status: 400,
    });
  }

  await ctx.runMutation(internal.issues.sync.receivePush, {
    sourceSystem,
    issues,
    projectId,
    moduleId,
  });

  return new Response(null, { status: 204 });
});

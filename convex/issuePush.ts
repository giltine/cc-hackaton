import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";

export const handleIssuePush = httpAction(async (ctx, request) => {
  const secret = process.env.CC_SECRET;
  const headerSecret = request.headers.get("X-CC-Secret");

  if (!secret || headerSecret !== secret) {
    return new Response("Unauthorized", { status: 401 });
  }

  const body = await request.json();
  const { sourceSystem, projectSlug, moduleSlug, issues, deletedExternalIds } =
    body;

  if (!sourceSystem || !projectSlug) {
    return new Response("Bad Request: missing sourceSystem or projectSlug", {
      status: 400,
    });
  }

  await ctx.runMutation(internal.issues.sync.receivePush, {
    sourceSystem,
    projectSlug,
    moduleSlug,
    issues: issues ?? [],
    deletedExternalIds: deletedExternalIds ?? [],
  });

  return new Response(null, { status: 204 });
});

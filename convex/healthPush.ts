import { httpAction } from "./_generated/server";
import { api } from "./_generated/api";

export const handleHealthPush = httpAction(async (ctx, request) => {
  const body = await request.json();

  const secret = process.env.CC_SECRET;
  if (!secret || body.secret !== secret) {
    return new Response("Unauthorized", { status: 401 });
  }

  const { secret: _secret, serviceKey, health, source, ...rest } = body;

  await ctx.runMutation(api.serviceHealth.upsert, {
    serviceKey,
    health,
    data: JSON.stringify(rest),
    source: "push",
  });

  return new Response(null, { status: 204 });
});

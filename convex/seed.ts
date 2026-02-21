import { mutation } from "./_generated/server";

export const seedArdi = mutation({
  args: {},
  handler: async (ctx) => {
    const existing = await ctx.db
      .query("projects")
      .withIndex("by_slug", (q) => q.eq("slug", "ardi"))
      .unique();

    if (existing) {
      return { status: "already_seeded", projectId: existing._id };
    }

    const now = Date.now();

    const projectId = await ctx.db.insert("projects", {
      name: "ARDI",
      slug: "ardi",
      description: "ARDI system monitoring",
      order: 1,
      gridColumns: 8,
      gridRows: 6,
      createdAt: now,
      updatedAt: now,
    });

    await ctx.db.insert("serviceTiles", {
      projectId,
      name: "ARDI Admin Daemon",
      serviceKey: "ardi-daemon",
      tileType: "ardi-daemon",
      gridX: 0,
      gridY: 0,
      width: 1,
      height: 1,
      createdAt: now,
      updatedAt: now,
    });

    await ctx.db.insert("serviceTiles", {
      projectId,
      name: "ARDI CRM",
      serviceKey: "ardi-crm",
      tileType: "ardi-crm",
      gridX: 2,
      gridY: 1,
      width: 2,
      height: 2,
      createdAt: now,
      updatedAt: now,
    });

    const emptyData = JSON.stringify({
      lastHeartbeat: null,
      lastSync: null,
      notifications: [],
    });

    await ctx.db.insert("serviceHealthCache", {
      serviceKey: "ardi-daemon",
      health: "unknown",
      data: emptyData,
      source: "seed",
      fetchedAt: now,
    });

    await ctx.db.insert("serviceHealthCache", {
      serviceKey: "ardi-crm",
      health: "unknown",
      data: emptyData,
      source: "seed",
      fetchedAt: now,
    });

    return { status: "seeded", projectId };
  },
});

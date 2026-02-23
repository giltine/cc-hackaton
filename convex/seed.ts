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

    // 1. Create umbrella project: ARDI
    const projectId = await ctx.db.insert("projects", {
      name: "ARDI",
      slug: "ardi",
      description: "ARDI retail management system",
      order: 0,
      createdAt: now,
      updatedAt: now,
    });

    // 2. Create module: ARDI CRM
    const moduleId = await ctx.db.insert("modules", {
      projectId,
      name: "ARDI CRM",
      slug: "ardi-crm",
      description: "Next.js + Convex CRM application",
      order: 0,
      gridColumns: 8,
      gridRows: 6,
      status: "active",
      createdAt: now,
      updatedAt: now,
    });

    // 3. Create service tiles (now referencing moduleId)
    await ctx.db.insert("serviceTiles", {
      moduleId,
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
      moduleId,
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

    // 4. Seed health cache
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

    // 5. Create a default board for the module
    await ctx.db.insert("boards", {
      projectId,
      moduleId,
      name: "ARDI CRM Board",
      columns: JSON.stringify([
        { id: "backlog", name: "Backlog" },
        { id: "todo", name: "To Do" },
        { id: "in_progress", name: "In Progress" },
        { id: "review", name: "Review" },
        { id: "done", name: "Done" },
      ]),
      createdBy: "seed",
      createdAt: now,
      updatedAt: now,
    });

    // 6. Initialize issue sync state
    await ctx.db.insert("issueSyncState", {
      sourceSystem: "ardi-crm",
      lastSyncedAt: 0,
      syncStatus: "ok",
      createdAt: now,
      updatedAt: now,
    });

    return { status: "seeded", projectId };
  },
});

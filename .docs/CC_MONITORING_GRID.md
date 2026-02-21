# CC Monitoring Grid — Implementation Plan v0.2

**Version:** 0.2
**Date:** February 2026
**Scope:** First proof-of-concept — ARDI project with daemon tile + CRM tile on a draggable grid

---

## 1. Architecture Overview

```
┌──────────────────────────────────────────────────────┐
│  GILTINĖ Control Center (CC)                         │
│  Next.js + Convex  ·  giltine.cc                     │
│                                                       │
│  ┌──────────┐  useQuery  ┌───────────────────────┐   │
│  │ Frontend  │◀══════════│ CC Convex              │   │
│  │ Grid +    │           │                         │   │
│  │ Tiles +   │           │ Tables:                 │   │
│  │ Dialogs   │           │  - projects             │   │
│  └──────────┘           │  - serviceTiles          │   │
│                          │  - serviceHealthCache ◀─┼─┐ │
│                          │  - notificationReadState│ │ │
│                          │                         │ │ │
│                          │ HTTP Endpoints:          │ │ │
│                          │  POST /api/health-push ─┼─┘ │
│                          │  (receives pushes)      │   │
│                          │                         │   │
│                          │ Cron / Actions:          │   │
│                          │  pingServiceHealth() ───┼──┐│
│                          └───────────────────────┘ │ ││
└────────────────────────────────────────────────────┘ ││
                                                        ││
          ┌──── push (on state change) ─────────────────┘│
          │     POST CC /api/health-push                  │
          │                                               │
          │     pull (periodic verification) ──────────────┘
          │     GET ARDI /api/cc/daemon-status
          │
┌─────────┴────────────────────────────────────────────┐
│  ARDI CRM (separate Convex deployment)                │
│                                                       │
│  Tables:                                              │
│  - daemonHeartbeats                                   │
│  - daemonSyncReports                                  │
│                                                       │
│  Logic:                                               │
│  - On heartbeat/sync insert → compute health          │
│  - If health changed → POST to CC /api/health-push    │
│                                                       │
│  HTTP Endpoints:                                      │
│  GET  /api/cc/daemon-status  (for CC pull/verify)     │
└───────────────────────────────────────────────────────┘
```

### Data Flow — Two Directions

**Push (ARDI CRM → CC):** When ARDI CRM receives a heartbeat or sync report from the daemon, it computes the new health state. If the state has changed (or there are new notification-worthy events), it immediately POSTs to CC's `/api/health-push` endpoint. CC writes this into `serviceHealthCache`, and because the frontend subscribes via `useQuery`, the tile updates instantly.

**Pull (CC → ARDI CRM):** CC periodically (every 10-15 minutes via Convex cron, or on page load) calls ARDI CRM's `GET /api/cc/daemon-status` to verify the cached state is accurate. This catches edge cases like: CC was down when a push happened, network blip ate a push, or state drifted somehow.

**Frontend reactivity:** The frontend never calls external APIs directly. It subscribes to CC's own `serviceHealthCache` table via `useQuery`. When a push or pull updates that table, the UI reacts immediately through Convex's real-time subscriptions.

---

## 2. ARDI CRM Changes (separate project / agent task)

### 2.1 New HTTP Endpoint: `GET /api/cc/daemon-status`

**Auth:** `Authorization: Bearer <CC_SECRET>`

**Response:**

```typescript
{
  serviceKey: "ardi-daemon",
  health: "healthy" | "degraded" | "offline",
  lastHeartbeat: {
    timestamp: string,           // ISO 8601
    centralServerAccessible: boolean,
  } | null,
  lastSync: {
    timestamp: string,
    status: "success" | "failure",
    productsChecked: number,
    productsSynced: number,
    filesUploaded: number,
    durationSeconds: number,
    error?: string,
  } | null,
  notifications: Array<{
    id: string,                  // Convex doc ID (for dedup)
    type: "heartbeat_issue" | "sync_failure" | "sync_success" | "info",
    message: string,
    timestamp: string,
    severity: "info" | "warning" | "error",
  }>
}
```

### 2.2 Health Computation Rules (hardcoded)

```
healthy  = lastHeartbeat < 2h ago  AND  lastSync.status === "success"
degraded = lastHeartbeat < 12h ago AND  (lastSync.status === "failure" OR lastSync missing)
offline  = lastHeartbeat > 12h ago AND  (lastSync.status === "failure" OR lastSync missing)
           OR no heartbeat ever recorded
```

### 2.3 Push to CC on State Change

When ARDI CRM processes a new heartbeat or sync report (in the existing HTTP actions that the daemon calls), add a post-processing step:

```
1. Compute new health state
2. Compare with previously computed state (store last-known state in a small 
   `serviceHealthState` table, or compute on the fly)
3. If changed OR new notification-worthy event → POST to CC
```

**Push payload (POST to CC's `/api/health-push`):**

```typescript
{
  serviceKey: "ardi-daemon",
  source: "ardi-crm",           // identifies which system is pushing
  secret: "<CC_SECRET>",        // auth
  health: "healthy" | "degraded" | "offline",
  lastHeartbeat: { ... } | null,
  lastSync: { ... } | null,
  notifications: [ ... ]        // only new/recent ones since last push
}
```

**When to push:**
- Every heartbeat that changes health state
- Every sync report (success or failure)  
- When centralServerAccessible flips from true→false or false→true

**Implementation:** The push is a fire-and-forget HTTP POST from a Convex action. If CC is down, the push silently fails — the periodic pull will catch up.

### 2.4 ARDI CRM New Table (minimal)

```typescript
// Optional: track last-known health to detect changes
daemonHealthState: defineTable({
  health: v.string(),           // "healthy" | "degraded" | "offline"  
  lastPushedAt: v.number(),     // when we last notified CC
  lastComputedAt: v.number(),
})
```

Single-row table. Updated on every heartbeat/sync. Compared against to decide whether to push.

---

## 3. CC Convex Schema

### 3.1 Schema (`convex/schema.ts`)

```typescript
import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  // Top-level project groupings (ARDI, SPAI, etc.)
  projects: defineTable({
    name: v.string(),                    // "ARDI"
    slug: v.string(),                    // "ardi" (URL segment)
    description: v.optional(v.string()),
    order: v.number(),                   // sidebar display order
    gridColumns: v.number(),             // grid dimensions for this project
    gridRows: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_slug", ["slug"]),

  // Service tiles placed on a project's grid
  serviceTiles: defineTable({
    projectId: v.id("projects"),
    name: v.string(),                    // "ARDI Admin Daemon"
    serviceKey: v.string(),              // "ardi-daemon" — stable identifier
    tileType: v.string(),               // "ardi-daemon" | "ardi-crm" | "generic"
    gridX: v.number(),                   // column (0-indexed)
    gridY: v.number(),                   // row (0-indexed)
    width: v.number(),                   // cells wide
    height: v.number(),                  // cells tall
    config: v.optional(v.string()),      // JSON for tile-specific settings
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_project", ["projectId"])
    .index("by_service_key", ["serviceKey"]),

  // Cached health state — written by push endpoint or pull action
  serviceHealthCache: defineTable({
    serviceKey: v.string(),              // "ardi-daemon"
    health: v.string(),                  // "healthy" | "degraded" | "offline" | "unknown"
    data: v.string(),                    // full JSON payload (lastHeartbeat, lastSync, notifications)
    source: v.string(),                  // "push" | "pull" — how this data arrived
    fetchedAt: v.number(),               // when this data was received/fetched
  }).index("by_service_key", ["serviceKey"]),

  // Per-user read state for notification badges
  notificationReadState: defineTable({
    userId: v.string(),                  // better-auth user ID
    serviceKey: v.string(),              // "ardi-daemon"
    lastViewedAt: v.number(),            // notifications newer than this = unread
  }).index("by_user_service", ["userId", "serviceKey"]),
});
```

### 3.2 Key Points

- **`serviceHealthCache`** is a single-row-per-service table. Push and pull both upsert into it. The frontend subscribes via `useQuery` and gets instant updates.
- **`source` field** lets you see whether the current data came from a push or a pull — useful for debugging.
- **`data` field** holds the full JSON payload including notifications array. Parsed on the frontend when the dialog opens.
- **Grid dimensions** live on the project, so each project can have a different grid size.

---

## 4. CC Endpoints & Functions

### 4.1 HTTP Endpoint: `POST /api/health-push`

Receives pushes from monitored services. Registered in CC's `convex/http.ts`.

```typescript
// convex/healthPush.ts — HTTP action
// 1. Validate Authorization header against CC_SECRET env var
// 2. Parse body: { serviceKey, source, health, ... }
// 3. Upsert into serviceHealthCache
// 4. Return 204
```

### 4.2 Queries

| Function | Description |
|---|---|
| `projects.list` | All projects, ordered by `order` field |
| `projects.getBySlug(slug)` | Single project by URL slug |
| `serviceTiles.byProject(projectId)` | All tiles for a project |
| `serviceHealth.get(serviceKey)` | Current cached health for a service |
| `serviceHealth.byProject(projectId)` | All health states for a project's tiles (joined) |
| `notificationReadState.get(userId, serviceKey)` | User's last viewed timestamp |

### 4.3 Mutations

| Function | Description |
|---|---|
| `serviceTiles.updatePosition(id, gridX, gridY)` | After drag-drop |
| `notificationReadState.markViewed(userId, serviceKey)` | Set lastViewedAt = now |
| `serviceHealth.upsert(serviceKey, health, data, source)` | Used by push endpoint and pull action |

### 4.4 Actions

| Function | Description |
|---|---|
| `serviceHealth.pullDaemonStatus()` | HTTP GET to ARDI CRM, then upsert into cache |

### 4.5 Cron (future, but design for it now)

```typescript
// convex/crons.ts
// Every 10 minutes: run serviceHealth.pullDaemonStatus()
// This ensures cache is never more than 10 min stale even if pushes fail
```

---

## 5. CC Frontend Components

### 5.1 Routing

```
/in/projects/ardi    → ARDI project grid page
```

Sidebar will list projects dynamically from Convex query.

### 5.2 Component Tree

```
ProjectPage (/in/projects/[slug]/page.tsx)
│
├── useQuery(projects.getBySlug, { slug })
├── useQuery(serviceTiles.byProject, { projectId })
├── useQuery(serviceHealth.byProject, { projectId })
│
└── MonitoringGrid
    ├── DndContext (from @dnd-kit/core)
    │   ├── GridBackground (96×96px cells, visual grid lines)
    │   ├── DroppableCell[] (collision detection targets)
    │   └── SortableContext
    │       └── DraggableTile[]
    │           ├── ArdiDaemonTile (1×1 = 96px)
    │           │   ├── HealthIndicator (CSS glow dot)
    │           │   ├── NotificationBadge (unread count)
    │           │   ├── ServiceLabel ("Daemon")
    │           │   └── TechBadge (Go icon)
    │           └── ArdiCrmTile (2×2 = 192px)
    │               ├── HealthIndicator
    │               ├── LogoComposite (Next.js + Convex)
    │               └── ServiceLabel ("ARDI CRM")
    │
    └── TileDialog (shadcn Dialog)
        ├── ArdiDaemonDialog
        │   ├── HealthSummary
        │   │   ├── StatusBadge ("Healthy" / "Degraded" / "Offline")
        │   │   ├── LastHeartbeat (relative time + server accessibility)
        │   │   └── LastSync (status + stats)
        │   └── NotificationList
        │       └── NotificationItem[] (icon + message + timestamp)
        └── ArdiCrmDialog (placeholder for now)
```

### 5.3 Grid Implementation (@dnd-kit)

```typescript
// Grid config from project
const CELL_SIZE = 96; // px
const { gridColumns, gridRows } = project;

// Grid renders as:
// - A container div with CSS Grid: grid-template-columns: repeat(cols, 96px)
// - Background: subtle grid lines via repeating-linear-gradient or borders
// - Tiles positioned via grid-column-start / grid-row-start + span
// - @dnd-kit handles drag with snap-to-grid modifiers
```

**@dnd-kit specifics:**
- `DndContext` with `closestCenter` collision strategy
- `useDraggable` on each tile
- `useDroppable` on each grid cell
- `snapCenterToCursor` + custom `snapToGrid` modifier (snap to 96px increments)
- On `onDragEnd`: compute new gridX/gridY from drop coordinates, validate no collision, call mutation

### 5.4 Notification Read Flow

```
1. useQuery(serviceHealth.get, { serviceKey: "ardi-daemon" })
   → returns { health, data: "{ notifications: [...] }" }

2. useQuery(notificationReadState.get, { userId, serviceKey })
   → returns { lastViewedAt }

3. Unread count = notifications.filter(n => n.timestamp > lastViewedAt).length
   → displayed on NotificationBadge

4. User clicks tile → Dialog opens
   → useMutation(notificationReadState.markViewed)({ serviceKey })
   → lastViewedAt updates → useQuery re-fires → badge count drops to 0

5. Push arrives from ARDI CRM → serviceHealthCache updates
   → useQuery re-fires → new notifications appear → badge count increases
```

---

## 6. Implementation Phases & Agent Tasks

### Phase 1: CC Foundation

**Task 1A — Convex Schema + Seed** (CC project)
- Create `convex/schema.ts` per Section 3
- Create `convex/projects.ts` with queries/mutations
- Create `convex/serviceTiles.ts` with queries/mutations  
- Create `convex/serviceHealth.ts` with queries/mutations
- Create `convex/notificationReadState.ts`
- Create `convex/seed.ts` — a mutation that creates:
  - Project: "ARDI", slug: "ardi", 8×6 grid
  - Tile: "ARDI Admin Daemon", serviceKey: "ardi-daemon", 1×1 at (0,0)
  - Tile: "ARDI CRM", serviceKey: "ardi-crm", 2×2 at (2,1)
  - Initial health cache: both services "unknown"
- Delete `convex/tasks.ts`
- Run `bunx convex dev` to verify schema

**Task 1B — Project Page + Static Grid** (CC project)
- Move route from `/in/ardi` to `/in/projects/ardi` (dynamic `[slug]` route)
- Build `ProjectPage` that loads project by slug
- Build `MonitoringGrid` component with CSS Grid (96px cells)
- Render tiles at their grid positions (no drag yet)
- Basic tile: shadcn Card with name + placeholder health dot
- Update sidebar to link to `/in/projects/ardi`

### Phase 2: Data Pipeline

**Task 2A — ARDI CRM Status Endpoint** (ARDI CRM project)
- Implement `GET /api/cc/daemon-status` HTTP action
- Health computation logic per Section 2.2
- Notification generation from recent heartbeats + sync reports
- Auth with `CC_SECRET`

**Task 2B — ARDI CRM Push Logic** (ARDI CRM project)
- Create `daemonHealthState` table (single row)
- After each heartbeat/sync insert: recompute health
- If changed or new event: POST to CC's `/api/health-push`
- Fire-and-forget (don't block the daemon response on CC availability)
- Add `CC_PUSH_URL` env var (CC's health-push endpoint URL)

**Task 2C — CC Health Push Endpoint** (CC project)
- Register `POST /api/health-push` in CC's `convex/http.ts`
- Validate `CC_SECRET`
- Upsert into `serviceHealthCache`
- Return 204

**Task 2D — CC Health Pull Action** (CC project)
- Implement `serviceHealth.pullDaemonStatus` action
- Calls ARDI CRM endpoint, upserts into cache
- Frontend triggers on page load via `useAction`
- Optional: Convex cron every 10 min

### Phase 3: Interactivity

**Task 3A — Tile Dialog + Notifications** (CC project)
- `TileDialog` wrapper (shadcn Dialog)
- `ArdiDaemonDialog`: parse health data, show summary + notification list
- `ArdiCrmDialog`: simple placeholder
- `HealthSummary` component: status badge, last heartbeat, last sync stats
- `NotificationList` + `NotificationItem` components
- Wire `notificationReadState.markViewed` on dialog open
- `NotificationBadge` on tiles showing unread count
- `HealthIndicator` component (CSS animated dot)

**Task 3B — Drag and Drop** (CC project)
- Install `@dnd-kit/core` + `@dnd-kit/utilities`
- Wrap grid in `DndContext`
- Make tiles draggable with snap-to-grid
- Collision detection against occupied cells
- On drop: `serviceTiles.updatePosition` mutation

### Phase 4: Polish

**Task 4A — Tile Visuals** (CC project)
- `ArdiDaemonTile`: proper layout with health dot, badge, tech icon, label
- `ArdiCrmTile`: Next.js + Convex logos, health dot
- CSS glow animations for health states
- Dark theme alignment with design tokens

**Task 4B — Dynamic Sidebar** (CC project)
- Query projects from Convex in sidebar
- Replace hardcoded links with dynamic list
- Show project health summary in sidebar (optional: aggregate dot)

---

## 7. Environment Variables

### CC project:
```env
# Existing
NEXT_PUBLIC_CONVEX_URL=...
NEXT_PUBLIC_CONVEX_SITE_URL=...

# New (Convex env vars for actions)
CC_SECRET=<shared-secret>
ARDI_CRM_STATUS_URL=https://ardi-actions.giltine.com/api/cc/daemon-status
```

### ARDI CRM project:
```env
# New
CC_SECRET=<same-shared-secret>
CC_PUSH_URL=https://cc-actions.giltine.cc/api/health-push
```

---

## 8. File Structure (CC project additions)

```
convex/
  schema.ts                              ← NEW
  projects.ts                            ← NEW
  serviceTiles.ts                        ← NEW
  serviceHealth.ts                       ← NEW
  notificationReadState.ts               ← NEW
  healthPush.ts                          ← NEW (HTTP action for receiving pushes)
  http.ts                                ← MODIFY (add health-push route)
  seed.ts                                ← NEW (dev helper)
  tasks.ts                               ← DELETE

app/in/projects/
  [slug]/
    page.tsx                             ← NEW (dynamic project page)

app/in/ardi/
  page.tsx                               ← DELETE (replaced by dynamic route)

lib/components/monitoring/
  MonitoringGrid.tsx                     ← NEW (grid container + dnd context)
  GridBackground.tsx                     ← NEW (visual grid lines)
  DraggableTile.tsx                      ← NEW (dnd-kit wrapper)
  HealthIndicator.tsx                    ← NEW (glowing dot)
  NotificationBadge.tsx                  ← NEW
  tiles/
    BaseTile.tsx                         ← NEW (shared frame/wrapper)
    ArdiDaemonTile.tsx                   ← NEW
    ArdiCrmTile.tsx                      ← NEW
  dialogs/
    TileDialog.tsx                       ← NEW (opens on tile click)
    ArdiDaemonDialog.tsx                 ← NEW
    ArdiCrmDialog.tsx                    ← NEW
    HealthSummary.tsx                    ← NEW
    NotificationList.tsx                 ← NEW

lib/hooks/
  useServiceHealth.ts                    ← NEW
  useUnreadCount.ts                      ← NEW
  useProjectBySlug.ts                    ← NEW
```

---

## 9. Decisions Made

| Question | Decision |
|---|---|
| Grid cell size | 96×96px |
| Project routing | `/in/projects/{slug}` (dynamic route) |
| DnD library | `@dnd-kit/core` + `@dnd-kit/utilities` |
| Health data flow | Push (ARDI→CC) + Pull (CC→ARDI) + `useQuery` for reactivity |
| Auth between systems | Separate `CC_SECRET` (not reusing `DAEMON_SECRET`) |
| Tile creation | Seed script for now, no add-tile UI in v1 |
| Frontend health access | `useQuery` on `serviceHealthCache` — never direct external API calls from frontend |

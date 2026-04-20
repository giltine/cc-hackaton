// Re-exports from `convex/orgs.ts` so `Org`/`ORGS`/`isOrg` and the
// Convex `orgValidator` derive from the same literal set. Client code
// keeps importing from `@/lib/constants/orgs`; Convex functions import
// directly from `convex/orgs.ts`.

export { ORGS, isOrg, type Org } from "@/convex/orgs";

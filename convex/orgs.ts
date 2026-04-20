// Shared `org` arg validator for Convex functions. Client-side, the
// same set lives in `lib/constants/orgs.ts` — kept in sync by convention.

import { v } from "convex/values";

export const orgValidator = v.union(
  v.literal("giltine"),
  v.literal("kmn"),
  v.literal("ardi"),
  v.literal("zoo"),
);

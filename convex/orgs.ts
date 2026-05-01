// Source of truth for the tracked `Org` literal set. Client code
// re-exports `ORGS`/`Org`/`isOrg` from `lib/constants/orgs.ts`; Convex
// functions import everything (including `orgValidator`) directly here.

import { v, type Infer } from "convex/values";

// export const ORGS = ["giltine", "kmn", "ardi", "zoo"] as const;
export const ORGS = ["giltine"] as const;

export const orgValidator = v.union(
  v.literal("giltine"),
  v.literal("kmn"),
  v.literal("ardi"),
  v.literal("zoo"),
);

export type Org = Infer<typeof orgValidator>;

export function isOrg(value: string): value is Org {
  return (ORGS as readonly string[]).includes(value);
}

export const ORGS = ["giltine", "kmn", "ardi", "zoo"] as const;
export type Org = (typeof ORGS)[number];

export function isOrg(value: string): value is Org {
  return (ORGS as readonly string[]).includes(value);
}

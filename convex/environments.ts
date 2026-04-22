import { v } from "convex/values";

export const environmentValidator = v.object({
  _id: v.id("environments"),
  _creationTime: v.number(),
  projectId: v.id("projects"),
  name: v.string(),
  kind: v.union(
    v.literal("production"),
    v.literal("dev"),
    v.literal("local"),
  ),
  isPrBranchTarget: v.boolean(),
  dokployProjectId: v.optional(v.string()),
  dokployEnvironmentId: v.optional(v.string()),
  dokployNextjsServiceId: v.optional(v.string()),
  dokployConvexServiceId: v.optional(v.string()),
  dokployPostgresServiceId: v.optional(v.string()),
  dokployTarget: v.optional(v.string()),
  appUrl: v.optional(v.string()),
  convexUrl: v.optional(v.string()),
  currentBranch: v.optional(v.string()),
  lastDeployedAt: v.optional(v.number()),
  lastDeployStatus: v.optional(v.string()),
  createdAt: v.number(),
  updatedAt: v.number(),
});

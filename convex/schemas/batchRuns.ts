import { v } from "convex/values";

export const requestedFromValidator = v.union(
  v.literal("cc"),
  v.literal("telegram"),
  v.literal("cc-webhook"),
  v.literal("chat"),
);

import { v } from "convex/values";

/**
 * Lexical editor content validator.
 * Validates the structured Lexical editor state object.
 */
export const lexicalContentValidator = v.object({
  root: v.object({
    children: v.array(v.any()),
    direction: v.optional(v.string()),
    format: v.optional(v.string()),
    indent: v.optional(v.number()),
    type: v.literal("root"),
    version: v.optional(v.number()),
  }),
});

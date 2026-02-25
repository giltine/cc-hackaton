import { z } from "zod";

// Create an interface for the node structure to use in type definitions
export interface LexicalNode {
  type: string;
  version: number;
  children?: LexicalNode[];
  text?: string;
  [key: string]: unknown; // For other properties
}

// Lexical content schema - using z.any() for children to avoid complex recursive type issues
export const lexicalContentSchema = z
  .object({
    root: z.object({
      children: z.array(z.any()),
      direction: z.string().optional(),
      format: z.string().optional(),
      indent: z.number().optional(),
      type: z.literal("root"),
      version: z.number().optional(),
    }),
  })
  .nullable() as z.ZodType<{
  root: {
    children: LexicalNode[];
    direction?: string;
    format?: string;
    indent?: number;
    type: "root";
    version?: number;
  };
} | null>;

export const nonEmptyLexicalDescription = lexicalContentSchema.refine(
  (content) => {
    // Skip validation if content is null or undefined (for optional fields)
    if (!content) return false;

    // Check if there are children nodes
    if (!content.root.children.length) return false;

    // Check if any of the children have text content
    const hasTextContent = content.root.children.some((node) => {
      // For text nodes, check text property
      if (node.type === "text" && node.text) return true;

      // For paragraph nodes, check if they have text children
      if (node.children) {
        return node.children.some(
          (child) => child.type === "text" && child.text,
        );
      }

      return false;
    });

    return hasTextContent;
  },
  {
    message: "Būtina įvesti aprašymą",
  },
);

export type LexicalContent = z.infer<typeof lexicalContentSchema>;

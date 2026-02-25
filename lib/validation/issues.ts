import { z } from "zod";
import { lexicalContentSchema } from "./lexical";

export const issueFormSchema = z.object({
  title: z.string().min(1, "Pavadinimas privalomas"),
  description: lexicalContentSchema,
  priority: z.enum(["low", "medium", "high"], {
    message: "Prioritetas privalomas",
  }),
  // fileIds will be handled separately - not part of the form for now
});

export type IssueFormData = z.infer<typeof issueFormSchema>;

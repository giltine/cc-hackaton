import { z } from "zod";

export const ENV_KINDS = ["production", "dev", "local"] as const;
export type EnvKind = (typeof ENV_KINDS)[number];

export const environmentFormSchema = z.object({
  dokployTarget: z.string().min(1, "Target is required"),
  name: z.string().trim().min(1, "Name is required"),
  kind: z.enum(ENV_KINDS),
  isPrBranchTarget: z.boolean(),
  dokployProjectId: z.string().min(1, "Dokploy project is required"),
  dokployEnvironmentId: z.string().min(1, "Dokploy environment is required"),
  dokployNextjsServiceId: z.string().min(1, "Next.js service is required"),
});

export type EnvironmentFormData = z.infer<typeof environmentFormSchema>;

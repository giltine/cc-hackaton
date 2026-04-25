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

export const provisionEnvironmentFormSchema = z.object({
  name: z.string().trim().min(1, "Name is required"),
  kind: z.enum(ENV_KINDS),
  isPrBranchTarget: z.boolean(),
  dokployTarget: z.string().min(1, "Target is required"),
  // Empty string means "create a new Dokploy project"; non-empty means
  // reuse an existing one.
  dokployProjectId: z.string(),
});

export type ProvisionEnvironmentFormData = z.infer<
  typeof provisionEnvironmentFormSchema
>;

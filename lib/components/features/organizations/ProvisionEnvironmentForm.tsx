"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { useAction, useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { useForm, useWatch, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { HugeiconsIcon } from "@hugeicons/react";
import { Loading03Icon } from "@hugeicons/core-free-icons";

import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { authClient } from "@/lib/auth-client";
import { useTranslation } from "@/lib/hooks/useTranslation";
import { safeAwait } from "@/lib/utils";
import {
  ENV_KINDS,
  provisionEnvironmentFormSchema,
  type EnvKind,
  type ProvisionEnvironmentFormData,
} from "@/lib/validation";
import { Button } from "@/lib/components/shadcn/button";
import { Checkbox } from "@/lib/components/shadcn/checkbox";
import { Field, FieldError, FieldLabel } from "@/lib/components/shadcn/field";
import { Input } from "@/lib/components/shadcn/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/lib/components/shadcn/select";

type DokployProject = { projectId: string; name: string };

type Props = {
  projectId: Id<"projects">;
  onDoneAction: () => void;
};

// Sentinel used as the SelectItem value for the "create new project"
// option, since Radix forbids empty-string values on SelectItem. We
// store the empty string in form state and map only at the Select
// boundary.
const CREATE_NEW = "__create_new__";

export function ProvisionEnvironmentForm({ projectId, onDoneAction }: Props) {
  const { projectCard, common } = useTranslation();
  const session = authClient.useSession();
  const currentUserId = session.data?.user.id;

  const translateError = useCallback(
    (error: Error, fallbackKey?: string): string => {
      if (error instanceof ConvexError) {
        const data = error.data as {
          code?: string;
          [k: string]: unknown;
        } | null;
        const str = (v: unknown) => String(v ?? "");
        switch (data?.code) {
          case "UNKNOWN_DOKPLOY_TARGET":
            return projectCard("envErrorUnknownTarget").replace(
              "{name}",
              str(data.name),
            );
          case "PROJECT_NOT_FOUND":
            return projectCard("envErrorProjectNotFound");
          case "ENVIRONMENT_KIND_ALREADY_EXISTS":
            return projectCard("envErrorKindAlreadyExists").replace(
              "{kind}",
              str(data.kind),
            );
          case "DOKPLOY_PARSE_ERROR":
            return projectCard("envErrorDokployParse").replace(
              "{path}",
              str(data.path),
            );
          case "DOKPLOY_BAD_RESPONSE":
            return projectCard("envErrorDokployBadResponse").replace(
              "{path}",
              str(data.path),
            );
          case "DOKPLOY_API_ERROR":
            return projectCard("envErrorDokployApi")
              .replace("{path}", str(data.path))
              .replace("{statusCode}", str(data.statusCode));
        }
      }
      return fallbackKey
        ? projectCard(fallbackKey)
        : projectCard("envErrorGeneric");
    },
    [projectCard],
  );

  const targets = useQuery(api.dokploy.listDokployTargets, {});
  const listDokployProjects = useAction(api.dokploy.listProjects);
  const provision = useMutation(api.environments.provision);

  const form = useForm<ProvisionEnvironmentFormData>({
    resolver: zodResolver(provisionEnvironmentFormSchema),
    mode: "onSubmit",
    defaultValues: {
      name: "",
      kind: "dev",
      isPrBranchTarget: false,
      dokployTarget: "",
      dokployProjectId: "",
    },
  });

  const { setValue, formState, handleSubmit, control } = form;

  const target = useWatch({ control, name: "dokployTarget" });

  const [dokployProjects, setDokployProjects] = useState<
    DokployProject[] | null
  >(null);

  // Auto-select the only configured target.
  const [prevTargets, setPrevTargets] = useState<typeof targets>(undefined);
  if (targets !== prevTargets) {
    setPrevTargets(targets);
    if (targets && targets.length === 1 && target === "") {
      setValue("dokployTarget", targets[0].name, { shouldValidate: false });
    }
  }

  const [prevTarget, setPrevTarget] = useState(target);
  if (target !== prevTarget) {
    setPrevTarget(target);
    setDokployProjects(null);
    setValue("dokployProjectId", "");
  }

  useEffect(() => {
    if (!target) return;
    if (targets === undefined || !targets.some((t) => t.name === target)) {
      return;
    }
    let cancelled = false;
    void (async () => {
      const [result, error] = await safeAwait(listDokployProjects({ target }));
      if (cancelled) return;
      if (error) {
        toast.error(translateError(error));
        setDokployProjects([]);
        return;
      }
      setDokployProjects(result ?? []);
    })();
    return () => {
      cancelled = true;
    };
  }, [target, targets, listDokployProjects, translateError]);

  const loadingDokployProjects = target !== "" && dokployProjects === null;

  const onSubmit = async (data: ProvisionEnvironmentFormData) => {
    if (!currentUserId) {
      toast.error(projectCard("envProvisionError"));
      return;
    }
    const [, error] = await safeAwait(
      provision({
        projectId,
        name: data.name,
        kind: data.kind,
        isPrBranchTarget: data.isPrBranchTarget,
        dokployTarget: data.dokployTarget,
        dokployProjectId:
          data.dokployProjectId === "" ? undefined : data.dokployProjectId,
        requestedBy: currentUserId,
      }),
    );
    if (error) {
      toast.error(translateError(error, "envProvisionError"));
      return;
    }
    toast.success(projectCard("envProvisionSuccess"));
    onDoneAction();
  };

  const kindLabel = (k: EnvKind): string =>
    projectCard(`envKind${k.charAt(0).toUpperCase()}${k.slice(1)}`);

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="border-border flex flex-col gap-3 border-t pt-3"
    >
      <Controller
        name="dokployTarget"
        control={control}
        render={({ field, fieldState }) => (
          <Field data-invalid={fieldState.invalid}>
            <FieldLabel htmlFor="provision-target">
              {projectCard("pickTarget")}
            </FieldLabel>
            <Select
              value={field.value || undefined}
              onValueChange={field.onChange}
              disabled={!targets || targets.length === 0}
            >
              <SelectTrigger
                id="provision-target"
                className="w-full"
                aria-invalid={fieldState.invalid}
              >
                <SelectValue placeholder={projectCard("pickTarget")}>
                  {field.value}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {(targets ?? []).map((t) => (
                  <SelectItem key={t.name} value={t.name}>
                    {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
          </Field>
        )}
      />

      <Controller
        name="name"
        control={control}
        render={({ field, fieldState }) => (
          <Field data-invalid={fieldState.invalid}>
            <FieldLabel htmlFor="provision-name">
              {projectCard("envName")}
            </FieldLabel>
            <Input
              id="provision-name"
              aria-invalid={fieldState.invalid}
              {...field}
            />
            {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
          </Field>
        )}
      />

      <Controller
        name="kind"
        control={control}
        render={({ field, fieldState }) => (
          <Field data-invalid={fieldState.invalid}>
            <FieldLabel htmlFor="provision-kind">
              {projectCard("envKind")}
            </FieldLabel>
            <Select value={field.value} onValueChange={field.onChange}>
              <SelectTrigger
                id="provision-kind"
                className="w-full"
                aria-invalid={fieldState.invalid}
              >
                <SelectValue>{kindLabel(field.value)}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {ENV_KINDS.map((k) => (
                  <SelectItem key={k} value={k}>
                    {kindLabel(k)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
          </Field>
        )}
      />

      <Controller
        name="isPrBranchTarget"
        control={control}
        render={({ field }) => (
          <label className="flex cursor-pointer items-center gap-2 text-xs">
            <Checkbox
              checked={field.value}
              onCheckedChange={(checked) => field.onChange(checked === true)}
            />
            <span>{projectCard("envIsPrBranchTarget")}</span>
          </label>
        )}
      />

      <Controller
        name="dokployProjectId"
        control={control}
        render={({ field, fieldState }) => {
          const selected =
            field.value !== "" && dokployProjects !== null
              ? (dokployProjects.find((p) => p.projectId === field.value) ??
                null)
              : null;
          return (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="provision-dokploy-project">
                {projectCard("pickOrCreateDokployProject")}
              </FieldLabel>
              <Select
                value={field.value === "" ? CREATE_NEW : field.value}
                onValueChange={(v) =>
                  field.onChange(v === CREATE_NEW ? "" : v)
                }
                disabled={!target || loadingDokployProjects}
              >
                <SelectTrigger
                  id="provision-dokploy-project"
                  className="w-full"
                  aria-invalid={fieldState.invalid}
                >
                  <SelectValue
                    placeholder={projectCard("pickOrCreateDokployProject")}
                  >
                    {loadingDokployProjects
                      ? projectCard("envLoadingProjects")
                      : field.value === ""
                        ? projectCard("createNewDokployProject")
                        : (selected?.name ?? field.value)}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={CREATE_NEW}>
                    {projectCard("createNewDokployProject")}
                  </SelectItem>
                  {(dokployProjects ?? []).map((p) => (
                    <SelectItem key={p.projectId} value={p.projectId}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
            </Field>
          );
        }}
      />

      <div className="flex justify-end gap-2 pt-1">
        <Button type="button" variant="outline" onClick={onDoneAction}>
          {common("cancel")}
        </Button>
        <Button
          type="submit"
          disabled={formState.isSubmitting || !currentUserId}
          className="font-display bg-(--bg-1)"
        >
          {formState.isSubmitting ? (
            <HugeiconsIcon
              icon={Loading03Icon}
              className="animate-spin"
              aria-hidden="true"
            />
          ) : null}
          {projectCard("provisionEnvironment")}
        </Button>
      </div>
    </form>
  );
}


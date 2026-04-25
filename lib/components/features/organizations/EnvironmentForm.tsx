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
import { useTranslation } from "@/lib/hooks/useTranslation";
import { safeAwait } from "@/lib/utils";
import {
  ENV_KINDS,
  environmentFormSchema,
  type EnvKind,
  type EnvironmentFormData,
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
type DokployApplication = {
  applicationId: string;
  name: string;
  sourceType?: string;
};
type DokployEnvironment = {
  environmentId: string;
  name: string;
  applications: DokployApplication[];
};

export type EnvironmentFormInitialValues = {
  name: string;
  kind: EnvKind;
  isPrBranchTarget: boolean;
  dokployTarget: string;
  dokployProjectId?: string;
  dokployEnvironmentId?: string;
  dokployNextjsServiceId?: string;
};

type Props = {
  projectId: Id<"projects">;
  mode: "add" | "edit";
  initialValues?: EnvironmentFormInitialValues;
  environmentId?: Id<"environments">;
  onDoneAction: () => void;
};

const isDokployNotFound = (err: Error): boolean =>
  err instanceof ConvexError &&
  (err.data as { code?: string; statusCode?: number } | null)?.code ===
    "DOKPLOY_API_ERROR" &&
  (err.data as { statusCode?: number } | null)?.statusCode === 404;

export function EnvironmentForm({
  projectId,
  mode,
  initialValues,
  environmentId,
  onDoneAction,
}: Props) {
  const { projectCard, common } = useTranslation();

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
  const listDokployEnvironments = useAction(
    api.dokploy.listEnvironmentsForProject,
  );
  const createEnvironment = useMutation(api.environments.create);
  const updateEnvironment = useMutation(api.environments.update);

  const form = useForm<EnvironmentFormData>({
    resolver: zodResolver(environmentFormSchema),
    defaultValues: {
      dokployTarget: initialValues?.dokployTarget ?? "",
      name: initialValues?.name ?? "",
      kind: initialValues?.kind ?? "dev",
      isPrBranchTarget: initialValues?.isPrBranchTarget ?? false,
      dokployProjectId: initialValues?.dokployProjectId ?? "",
      dokployEnvironmentId: initialValues?.dokployEnvironmentId ?? "",
      dokployNextjsServiceId: initialValues?.dokployNextjsServiceId ?? "",
    },
  });

  const { setValue, formState, handleSubmit, control } = form;

  const target = useWatch({ control, name: "dokployTarget" });
  const dokployProjectId = useWatch({ control, name: "dokployProjectId" });
  const dokployEnvironmentId = useWatch({
    control,
    name: "dokployEnvironmentId",
  });
  const serviceId = useWatch({ control, name: "dokployNextjsServiceId" });

  const [dokployProjects, setDokployProjects] = useState<
    DokployProject[] | null
  >(null);
  const [dokployEnvironments, setDokployEnvironments] = useState<
    DokployEnvironment[] | null
  >(null);

  // Auto-select the only configured target in add mode.
  const [prevTargets, setPrevTargets] = useState<typeof targets>(undefined);
  if (targets !== prevTargets) {
    setPrevTargets(targets);
    if (mode === "add" && targets && targets.length === 1 && target === "") {
      setValue("dokployTarget", targets[0].name, { shouldValidate: true });
    }
  }

  // Target change invalidates the project list and everything downstream
  // (see CLAUDE.md "Effect Rules" — adjust during render, don't setState
  // inside useEffect). Initialize prev to current so edit mode does not
  // wipe its pre-filled state on first render.
  //
  // Reset writes omit `shouldValidate` so cleared fields don't force
  // validation outside the submit flow. The dependent <Select>s are
  // disabled until their parent has a value, so the user must engage
  // with each one in cascade order anyway.
  const [prevTarget, setPrevTarget] = useState(target);
  if (target !== prevTarget) {
    setPrevTarget(target);
    setDokployProjects(null);
    setDokployEnvironments(null);
    setValue("dokployProjectId", "");
    setValue("dokployEnvironmentId", "");
    setValue("dokployNextjsServiceId", "");
  }

  // Project change invalidates the environment list and service selection.
  const [prevDokployProjectId, setPrevDokployProjectId] =
    useState(dokployProjectId);
  if (dokployProjectId !== prevDokployProjectId) {
    setPrevDokployProjectId(dokployProjectId);
    setDokployEnvironments(null);
    setValue("dokployEnvironmentId", "");
    setValue("dokployNextjsServiceId", "");
  }

  // The stored target was removed from `DOKPLOY_TARGETS` since this env
  // was created. We still surface it in the dropdown as a disabled
  // option so the user can see what was previously set.
  const orphanTarget =
    initialValues?.dokployTarget !== undefined &&
    targets !== undefined &&
    !targets.some((t) => t.name === initialValues.dokployTarget)
      ? initialValues.dokployTarget
      : null;
  const targetNotConfigured = orphanTarget !== null && target === orphanTarget;

  useEffect(() => {
    if (!target) return;
    // Skip the fetch while targets is still loading, or if the target
    // isn't in the configured list.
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

  useEffect(() => {
    if (!target || !dokployProjectId) return;
    if (targets === undefined || !targets.some((t) => t.name === target)) {
      return;
    }
    let cancelled = false;
    void (async () => {
      const [result, error] = await safeAwait(
        listDokployEnvironments({ target, projectId: dokployProjectId }),
      );
      if (cancelled) return;
      if (error) {
        if (!isDokployNotFound(error)) {
          toast.error(translateError(error));
        }
        // 404 falls through to an empty list — the inline "missing"
        // warning is derived below from the empty list + stored ID.
        setDokployEnvironments([]);
        return;
      }
      setDokployEnvironments(result ?? []);
    })();
    return () => {
      cancelled = true;
    };
  }, [
    target,
    dokployProjectId,
    targets,
    listDokployEnvironments,
    translateError,
  ]);

  const loadingDokployProjects =
    target !== "" && !targetNotConfigured && dokployProjects === null;
  const loadingDokployEnvironments =
    dokployProjectId !== "" && dokployEnvironments === null;

  // A stored ID is "missing" when the freshly-fetched list loaded but
  // doesn't contain it — the resource was deleted in Dokploy, or the
  // upstream listProjects/listEnvironments call returned a 404 (which
  // we coalesce into an empty array above).
  const selectedDokployProject =
    dokployProjectId !== "" && dokployProjects !== null
      ? (dokployProjects.find((p) => p.projectId === dokployProjectId) ?? null)
      : null;
  const projectMissing =
    dokployProjectId !== "" &&
    dokployProjects !== null &&
    selectedDokployProject === null;

  const selectedDokployEnvironment =
    dokployEnvironmentId !== "" && dokployEnvironments !== null
      ? (dokployEnvironments.find(
          (e) => e.environmentId === dokployEnvironmentId,
        ) ?? null)
      : null;
  const environmentMissing =
    dokployEnvironmentId !== "" &&
    dokployEnvironments !== null &&
    selectedDokployEnvironment === null;

  const applications = selectedDokployEnvironment?.applications ?? [];

  // The upstream cascade clears dokployNextjsServiceId on environment
  // change, so we only set it here when the sole candidate is obvious.
  if (dokployEnvironmentId && applications.length === 1 && serviceId === "") {
    setValue("dokployNextjsServiceId", applications[0].applicationId, {
      shouldValidate: true,
    });
  }

  const selectedApplication =
    serviceId !== ""
      ? (applications.find((a) => a.applicationId === serviceId) ?? null)
      : null;
  const serviceMissing =
    serviceId !== "" && applications.length > 0 && selectedApplication === null;

  const onSubmit = async (data: EnvironmentFormData) => {
    if (targetNotConfigured) return;

    if (mode === "add") {
      const [, error] = await safeAwait(
        createEnvironment({ projectId, ...data }),
      );
      if (error) {
        toast.error(translateError(error, "envCreateError"));
        return;
      }
      toast.success(projectCard("envCreateSuccess"));
      onDoneAction();
      return;
    }

    if (!environmentId) return;
    const [, error] = await safeAwait(
      updateEnvironment({ id: environmentId, ...data }),
    );
    if (error) {
      toast.error(translateError(error, "envUpdateError"));
      return;
    }
    toast.success(projectCard("envUpdateSuccess"));
    onDoneAction();
  };

  const kindLabel = (k: EnvKind): string =>
    projectCard(`envKind${k.charAt(0).toUpperCase()}${k.slice(1)}`);

  const submitLabel =
    mode === "add" ? projectCard("addEnvironment") : common("save");

  // When an environment is picked but no Controller for the service field
  // is rendered (applications.length === 0, or === 1 before the auto-select
  // effect populates serviceId), validation will fail on submit with no UI
  // surface for the FieldError. Disable submit so the user gets clear
  // feedback paired with the inline "no service found" hint.
  const serviceFieldUnreachable =
    !!dokployEnvironmentId &&
    applications.length <= 1 &&
    serviceId === "";

  const canSubmit =
    !formState.isSubmitting &&
    !targetNotConfigured &&
    (mode === "add" || formState.isDirty) &&
    !serviceFieldUnreachable;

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
            <FieldLabel htmlFor="env-target">
              {projectCard("pickTarget")}
            </FieldLabel>
            <Select
              value={field.value || undefined}
              onValueChange={(v) =>
                field.onChange(typeof v === "string" ? v : "")
              }
              disabled={!targets || targets.length === 0}
            >
              <SelectTrigger
                id="env-target"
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
                {orphanTarget && (
                  <SelectItem key={orphanTarget} value={orphanTarget} disabled>
                    {orphanTarget}
                  </SelectItem>
                )}
              </SelectContent>
            </Select>
            {targetNotConfigured && orphanTarget && (
              <div className="text-destructive text-xs">
                {projectCard("envTargetNotConfigured").replace(
                  "{name}",
                  orphanTarget,
                )}
              </div>
            )}
            {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
          </Field>
        )}
      />

      <Controller
        name="name"
        control={control}
        render={({ field, fieldState }) => (
          <Field data-invalid={fieldState.invalid}>
            <FieldLabel htmlFor="env-name">{projectCard("envName")}</FieldLabel>
            <Input id="env-name" aria-invalid={fieldState.invalid} {...field} />
            {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
          </Field>
        )}
      />

      <Controller
        name="kind"
        control={control}
        render={({ field, fieldState }) => (
          <Field data-invalid={fieldState.invalid}>
            <FieldLabel htmlFor="env-kind">{projectCard("envKind")}</FieldLabel>
            <Select value={field.value} onValueChange={field.onChange}>
              <SelectTrigger
                id="env-kind"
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
        render={({ field, fieldState }) => (
          <Field data-invalid={fieldState.invalid}>
            <FieldLabel htmlFor="env-dokploy-project">
              {projectCard("pickDokployProject")}
            </FieldLabel>
            <Select
              value={field.value || undefined}
              onValueChange={(v) => {
                if (typeof v === "string") field.onChange(v);
              }}
              disabled={
                !target || targetNotConfigured || loadingDokployProjects
              }
            >
              <SelectTrigger
                id="env-dokploy-project"
                className="w-full"
                aria-invalid={fieldState.invalid}
              >
                <SelectValue
                  placeholder={
                    loadingDokployProjects
                      ? projectCard("envLoadingProjects")
                      : projectCard("pickDokployProject")
                  }
                >
                  {selectedDokployProject?.name ??
                    (projectMissing ? field.value || undefined : undefined)}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {(dokployProjects ?? []).map((p) => (
                  <SelectItem key={p.projectId} value={p.projectId}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {projectMissing && field.value && (
              <div className="text-destructive text-xs">
                {projectCard("envDokployResourceNotFound").replace(
                  "{id}",
                  field.value,
                )}
              </div>
            )}
            {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
          </Field>
        )}
      />

      <Controller
        name="dokployEnvironmentId"
        control={control}
        render={({ field, fieldState }) => (
          <Field data-invalid={fieldState.invalid}>
            <FieldLabel htmlFor="env-dokploy-env">
              {projectCard("pickDokployEnvironment")}
            </FieldLabel>
            <Select
              value={field.value || undefined}
              onValueChange={(v) => {
                if (typeof v === "string") field.onChange(v);
              }}
              disabled={!dokployProjectId || loadingDokployEnvironments}
            >
              <SelectTrigger
                id="env-dokploy-env"
                className="w-full"
                aria-invalid={fieldState.invalid}
              >
                <SelectValue
                  placeholder={
                    loadingDokployEnvironments
                      ? projectCard("envLoadingEnvironments")
                      : projectCard("pickDokployEnvironment")
                  }
                >
                  {selectedDokployEnvironment?.name ??
                    (environmentMissing ? field.value || undefined : undefined)}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {(dokployEnvironments ?? []).map((e) => (
                  <SelectItem key={e.environmentId} value={e.environmentId}>
                    {e.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {environmentMissing && field.value && (
              <div className="text-destructive text-xs">
                {projectCard("envDokployResourceNotFound").replace(
                  "{id}",
                  field.value,
                )}
              </div>
            )}
            {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
          </Field>
        )}
      />

      {dokployEnvironmentId &&
        applications.length === 0 &&
        !loadingDokployEnvironments &&
        !environmentMissing && (
          <div className="text-destructive text-xs">
            {projectCard("noNextjsServiceFound")}
          </div>
        )}

      {dokployEnvironmentId && applications.length > 1 && (
        <Controller
          name="dokployNextjsServiceId"
          control={control}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="env-service">
                {projectCard("pickNextjsService")}
              </FieldLabel>
              <Select
                value={field.value || undefined}
                onValueChange={(v) =>
                  field.onChange(typeof v === "string" ? v : "")
                }
              >
                <SelectTrigger
                  id="env-service"
                  className="w-full"
                  aria-invalid={fieldState.invalid}
                >
                  <SelectValue placeholder={projectCard("pickNextjsService")}>
                    {selectedApplication?.name ??
                      (serviceMissing ? field.value || undefined : undefined)}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {applications.map((a) => (
                    <SelectItem key={a.applicationId} value={a.applicationId}>
                      {a.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
            </Field>
          )}
        />
      )}

      {serviceMissing && serviceId && (
        <div className="text-destructive text-xs">
          {projectCard("envDokployResourceNotFound").replace("{id}", serviceId)}
        </div>
      )}

      <div className="flex justify-end gap-2 pt-1">
        {mode === "edit" && (
          <Button type="button" variant="outline" onClick={onDoneAction}>
            {common("cancel")}
          </Button>
        )}
        <Button
          type="submit"
          disabled={!canSubmit}
          className="font-display bg-(--bg-1)"
        >
          {formState.isSubmitting ? (
            <HugeiconsIcon
              icon={Loading03Icon}
              className="animate-spin"
              aria-hidden="true"
            />
          ) : null}
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}

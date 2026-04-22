"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { useAction, useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { HugeiconsIcon } from "@hugeicons/react";
import { Loading03Icon } from "@hugeicons/core-free-icons";

import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useTranslation } from "@/lib/hooks/useTranslation";
import { safeAwait } from "@/lib/utils";
import { Button } from "@/lib/components/shadcn/button";
import { Checkbox } from "@/lib/components/shadcn/checkbox";
import { Input } from "@/lib/components/shadcn/input";
import { Label } from "@/lib/components/shadcn/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/lib/components/shadcn/select";

const ENV_KINDS = ["production", "dev", "local"] as const;
type EnvKind = (typeof ENV_KINDS)[number];
const isEnvKind = (v: unknown): v is EnvKind =>
  typeof v === "string" && (ENV_KINDS as readonly string[]).includes(v);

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
  onDone: () => void;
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
  onDone,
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

  const [target, setTarget] = useState<string | null>(
    initialValues?.dokployTarget ?? null,
  );
  const [name, setName] = useState(initialValues?.name ?? "");
  const [kind, setKind] = useState<EnvKind>(initialValues?.kind ?? "dev");
  const [isPrBranchTarget, setIsPrBranchTarget] = useState(
    initialValues?.isPrBranchTarget ?? false,
  );

  const [dokployProjects, setDokployProjects] = useState<
    DokployProject[] | null
  >(null);
  const [dokployProjectId, setDokployProjectId] = useState<string | null>(
    initialValues?.dokployProjectId ?? null,
  );

  const [dokployEnvironments, setDokployEnvironments] = useState<
    DokployEnvironment[] | null
  >(null);
  const [dokployEnvironmentId, setDokployEnvironmentId] = useState<
    string | null
  >(initialValues?.dokployEnvironmentId ?? null);

  const [serviceId, setServiceId] = useState<string | null>(
    initialValues?.dokployNextjsServiceId ?? null,
  );
  const [submitting, setSubmitting] = useState(false);

  // Auto-select the only configured target in add mode.
  const [prevTargets, setPrevTargets] = useState<typeof targets>(undefined);
  if (targets !== prevTargets) {
    setPrevTargets(targets);
    if (
      mode === "add" &&
      targets &&
      targets.length === 1 &&
      target === null
    ) {
      setTarget(targets[0].name);
    }
  }

  // Target change invalidates the project list and everything downstream
  // (see CLAUDE.md "Effect Rules" — adjust during render, don't setState
  // inside useEffect). Initialize prev to current so edit mode does not
  // wipe its pre-filled state on first render.
  const [prevTarget, setPrevTarget] = useState(target);
  if (target !== prevTarget) {
    setPrevTarget(target);
    setDokployProjects(null);
    setDokployProjectId(null);
    setDokployEnvironments(null);
    setDokployEnvironmentId(null);
    setServiceId(null);
  }
  // Project change invalidates the environment list and service selection.
  const [prevDokployProjectId, setPrevDokployProjectId] =
    useState(dokployProjectId);
  if (dokployProjectId !== prevDokployProjectId) {
    setPrevDokployProjectId(dokployProjectId);
    setDokployEnvironments(null);
    setDokployEnvironmentId(null);
    setServiceId(null);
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
  const targetNotConfigured =
    orphanTarget !== null && target === orphanTarget;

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
  }, [target, dokployProjectId, targets, listDokployEnvironments, translateError]);

  const loadingDokployProjects =
    target !== null && !targetNotConfigured && dokployProjects === null;
  const loadingDokployEnvironments =
    dokployProjectId !== null && dokployEnvironments === null;

  // The stored ID isn't found in the freshly-fetched list. Either the
  // resource was deleted in Dokploy or the listProjects/listEnvironments
  // call returned a 404 (which we coalesce into an empty array above).
  const projectMissing =
    dokployProjectId !== null &&
    dokployProjects !== null &&
    !dokployProjects.some((p) => p.projectId === dokployProjectId);

  const environmentMissing =
    dokployEnvironmentId !== null &&
    dokployEnvironments !== null &&
    !dokployEnvironments.some(
      (e) => e.environmentId === dokployEnvironmentId,
    );

  const selectedDokployEnvironment =
    dokployEnvironments?.find((e) => e.environmentId === dokployEnvironmentId) ??
    null;

  const applications = selectedDokployEnvironment?.applications ?? [];

  // Auto-select the service when the selected environment exposes
  // exactly one application. The change-trackers above clear `serviceId`
  // when the environment changes, so we only need to set it here.
  if (
    dokployEnvironmentId &&
    applications.length === 1 &&
    serviceId === null
  ) {
    setServiceId(applications[0].applicationId);
  }

  const serviceMissing =
    !!serviceId &&
    applications.length > 0 &&
    !applications.some((a) => a.applicationId === serviceId);

  const canSubmit =
    !submitting &&
    !targetNotConfigured &&
    target !== null &&
    name.trim().length > 0 &&
    dokployProjectId !== null &&
    dokployEnvironmentId !== null &&
    serviceId !== null;

  const handleSubmit = async () => {
    if (
      !canSubmit ||
      !target ||
      !dokployProjectId ||
      !dokployEnvironmentId ||
      !serviceId
    ) {
      return;
    }
    setSubmitting(true);
    if (mode === "add") {
      const [, error] = await safeAwait(
        createEnvironment({
          projectId,
          name: name.trim(),
          kind,
          isPrBranchTarget,
          dokployTarget: target,
          dokployProjectId,
          dokployEnvironmentId,
          dokployNextjsServiceId: serviceId,
        }),
      );
      setSubmitting(false);
      if (error) {
        toast.error(translateError(error, "envCreateError"));
        return;
      }
      toast.success(projectCard("envCreateSuccess"));
      onDone();
      return;
    }

    if (!environmentId) {
      setSubmitting(false);
      return;
    }
    const [, error] = await safeAwait(
      updateEnvironment({
        id: environmentId,
        name: name.trim(),
        kind,
        isPrBranchTarget,
        dokployTarget: target,
        dokployProjectId,
        dokployEnvironmentId,
        dokployNextjsServiceId: serviceId,
      }),
    );
    setSubmitting(false);
    if (error) {
      toast.error(translateError(error, "envUpdateError"));
      return;
    }
    toast.success(projectCard("envUpdateSuccess"));
    onDone();
  };

  const kindLabel = (k: EnvKind): string =>
    projectCard(`envKind${k.charAt(0).toUpperCase()}${k.slice(1)}`);

  const submitLabel =
    mode === "add" ? projectCard("addEnvironment") : common("save");

  return (
    <div className="border-border flex flex-col gap-3 border-t pt-3">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="env-target">{projectCard("pickTarget")}</Label>
        <Select
          value={target ?? undefined}
          onValueChange={(v) => setTarget(typeof v === "string" ? v : null)}
          disabled={!targets || targets.length === 0}
        >
          <SelectTrigger id="env-target" className="w-full">
            <SelectValue placeholder={projectCard("pickTarget")}>
              {target}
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
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="env-name">{projectCard("envName")}</Label>
        <Input
          id="env-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="env-kind">{projectCard("envKind")}</Label>
        <Select
          value={kind}
          onValueChange={(v) => {
            if (isEnvKind(v)) setKind(v);
          }}
        >
          <SelectTrigger id="env-kind" className="w-full">
            <SelectValue>{kindLabel(kind)}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {ENV_KINDS.map((k) => (
              <SelectItem key={k} value={k}>
                {kindLabel(k)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <label className="flex cursor-pointer items-center gap-2 text-xs">
        <Checkbox
          checked={isPrBranchTarget}
          onCheckedChange={(checked) => setIsPrBranchTarget(checked === true)}
        />
        <span>{projectCard("envIsPrBranchTarget")}</span>
      </label>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="env-dokploy-project">
          {projectCard("pickDokployProject")}
        </Label>
        <Select
          value={dokployProjectId ?? undefined}
          onValueChange={(v) => {
            if (typeof v === "string") setDokployProjectId(v);
          }}
          disabled={!target || targetNotConfigured || loadingDokployProjects}
        >
          <SelectTrigger id="env-dokploy-project" className="w-full">
            <SelectValue
              placeholder={
                loadingDokployProjects
                  ? projectCard("envLoadingProjects")
                  : projectCard("pickDokployProject")
              }
            >
              {dokployProjects?.find((p) => p.projectId === dokployProjectId)
                ?.name ?? (projectMissing ? (dokployProjectId ?? undefined) : undefined)}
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
        {projectMissing && dokployProjectId && (
          <div className="text-destructive text-xs">
            {projectCard("envDokployResourceNotFound").replace(
              "{id}",
              dokployProjectId,
            )}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="env-dokploy-env">
          {projectCard("pickDokployEnvironment")}
        </Label>
        <Select
          value={dokployEnvironmentId ?? undefined}
          onValueChange={(v) => {
            if (typeof v === "string") setDokployEnvironmentId(v);
          }}
          disabled={!dokployProjectId || loadingDokployEnvironments}
        >
          <SelectTrigger id="env-dokploy-env" className="w-full">
            <SelectValue
              placeholder={
                loadingDokployEnvironments
                  ? projectCard("envLoadingEnvironments")
                  : projectCard("pickDokployEnvironment")
              }
            >
              {dokployEnvironments?.find(
                (e) => e.environmentId === dokployEnvironmentId,
              )?.name ??
                (environmentMissing
                  ? (dokployEnvironmentId ?? undefined)
                  : undefined)}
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
        {environmentMissing && dokployEnvironmentId && (
          <div className="text-destructive text-xs">
            {projectCard("envDokployResourceNotFound").replace(
              "{id}",
              dokployEnvironmentId,
            )}
          </div>
        )}
      </div>

      {dokployEnvironmentId &&
        applications.length === 0 &&
        !loadingDokployEnvironments &&
        !environmentMissing && (
          <div className="text-destructive text-xs">
            {projectCard("noNextjsServiceFound")}
          </div>
        )}

      {dokployEnvironmentId && applications.length > 1 && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="env-service">
            {projectCard("pickNextjsService")}
          </Label>
          <Select
            value={serviceId ?? undefined}
            onValueChange={(v) =>
              setServiceId(typeof v === "string" ? v : null)
            }
          >
            <SelectTrigger id="env-service" className="w-full">
              <SelectValue placeholder={projectCard("pickNextjsService")}>
                {applications.find((a) => a.applicationId === serviceId)
                  ?.name ?? (serviceMissing ? (serviceId ?? undefined) : undefined)}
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
        </div>
      )}

      {serviceMissing && serviceId && (
        <div className="text-destructive text-xs">
          {projectCard("envDokployResourceNotFound").replace("{id}", serviceId)}
        </div>
      )}

      <div className="flex justify-end gap-2 pt-1">
        {mode === "edit" && (
          <Button variant="outline" onClick={onDone}>
            {common("cancel")}
          </Button>
        )}
        <Button onClick={() => void handleSubmit()} disabled={!canSubmit}>
          {submitting ? (
            <HugeiconsIcon
              icon={Loading03Icon}
              className="animate-spin"
              aria-hidden="true"
            />
          ) : null}
          {submitLabel}
        </Button>
      </div>
    </div>
  );
}

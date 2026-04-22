"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useAction, useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { HugeiconsIcon } from "@hugeicons/react";
import { Delete02Icon, Loading03Icon } from "@hugeicons/core-free-icons";

import { api } from "@/convex/_generated/api";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import { useTranslation } from "@/lib/hooks/useTranslation";
import { safeAwait } from "@/lib/utils";
import { Button } from "@/lib/components/shadcn/button";
import { Checkbox } from "@/lib/components/shadcn/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/lib/components/shadcn/dialog";
import { Input } from "@/lib/components/shadcn/input";
import { Label } from "@/lib/components/shadcn/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/lib/components/shadcn/select";

type Props = {
  projectId: Id<"projects">;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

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

export function EnvironmentsDialog({ projectId, open, onOpenChange }: Props) {
  const { projectCard } = useTranslation();

  const translateError = (error: Error, fallbackKey?: string): string => {
    if (error instanceof ConvexError) {
      const data = error.data as { code?: string; [k: string]: unknown } | null;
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
  };

  const environments = useQuery(api.environments.listByProject, { projectId });
  const targets = useQuery(api.dokploy.listDokployTargets, {});
  const listDokployProjects = useAction(api.dokploy.listProjects);
  const listDokployEnvironments = useAction(
    api.dokploy.listEnvironmentsForProject,
  );
  const createEnvironment = useMutation(api.environments.create);
  const removeEnvironment = useMutation(api.environments.remove);

  const [target, setTarget] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<EnvKind>("dev");
  const [isPrBranchTarget, setIsPrBranchTarget] = useState(false);

  const [dokployProjects, setDokployProjects] = useState<
    DokployProject[] | null
  >(null);
  const [dokployProjectId, setDokployProjectId] = useState<string | null>(null);

  const [dokployEnvironments, setDokployEnvironments] = useState<
    DokployEnvironment[] | null
  >(null);
  const [dokployEnvironmentId, setDokployEnvironmentId] = useState<
    string | null
  >(null);

  const [serviceId, setServiceId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Auto-select the only configured target.
  const [prevTargets, setPrevTargets] = useState<typeof targets>(undefined);
  if (targets !== prevTargets) {
    setPrevTargets(targets);
    if (targets && targets.length === 1 && target === null) {
      setTarget(targets[0].name);
    }
  }

  // Reset the form on open. Keep the auto-selected target so the Dokploy
  // project list doesn't need to be re-fetched when re-opening.
  const [prevOpen, setPrevOpen] = useState(open);
  if (open && !prevOpen) {
    setName("");
    setKind("dev");
    setIsPrBranchTarget(false);
    setDokployProjectId(null);
    setDokployEnvironmentId(null);
    setServiceId(null);
  }
  if (open !== prevOpen) {
    setPrevOpen(open);
  }

  // Target change invalidates the project list and everything downstream
  // (see CLAUDE.md "Effect Rules" — adjust during render, don't setState
  // inside useEffect).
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

  useEffect(() => {
    if (!open || !target) return;
    let cancelled = false;
    void (async () => {
      const [result, error] = await safeAwait(listDokployProjects({ target }));
      if (cancelled) return;
      if (error) {
        toast.error(translateError(error));
        setDokployProjects([]);
        return;
      }
      setDokployProjects(result);
    })();
    return () => {
      cancelled = true;
    };
  }, [open, target, listDokployProjects]);

  useEffect(() => {
    if (!open || !target || !dokployProjectId) return;
    let cancelled = false;
    void (async () => {
      const [result, error] = await safeAwait(
        listDokployEnvironments({ target, projectId: dokployProjectId }),
      );
      if (cancelled) return;
      if (error) {
        toast.error(translateError(error));
        setDokployEnvironments([]);
        return;
      }
      setDokployEnvironments(result);
    })();
    return () => {
      cancelled = true;
    };
  }, [open, target, dokployProjectId, listDokployEnvironments]);

  const loadingDokployProjects = target !== null && dokployProjects === null;
  const loadingDokployEnvironments =
    dokployProjectId !== null && dokployEnvironments === null;

  const selectedDokployEnvironment =
    dokployEnvironments?.find((e) => e.environmentId === dokployEnvironmentId) ??
    null;

  const applications = selectedDokployEnvironment?.applications ?? [];

  // Auto-select the service when an environment exposes exactly one
  // application. The prev-env tracker above already clears `serviceId`
  // when the environment changes, so we only need to set it here.
  if (
    dokployEnvironmentId &&
    applications.length === 1 &&
    serviceId === null
  ) {
    setServiceId(applications[0].applicationId);
  }

  const canSubmit =
    !submitting &&
    target !== null &&
    name.trim().length > 0 &&
    dokployProjectId !== null &&
    dokployEnvironmentId !== null &&
    serviceId !== null;

  const handleSubmit = async () => {
    if (!canSubmit || !target || !dokployProjectId || !dokployEnvironmentId || !serviceId) {
      return;
    }
    setSubmitting(true);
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
    onOpenChange(false);
  };

  const handleDelete = async (env: Doc<"environments">) => {
    if (!window.confirm(projectCard("envDeleteConfirm"))) return;
    const [, error] = await safeAwait(removeEnvironment({ id: env._id }));
    if (error) {
      toast.error(translateError(error, "envDeleteError"));
      return;
    }
    toast.success(projectCard("envDeleteSuccess"));
  };

  const kindLabel = (k: EnvKind): string =>
    projectCard(`envKind${k.charAt(0).toUpperCase()}${k.slice(1)}`);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{projectCard("environmentsDialogTitle")}</DialogTitle>
          <DialogDescription>
            {projectCard("addEnvironment")}
          </DialogDescription>
        </DialogHeader>

        <div className="flex max-h-[70vh] flex-col gap-4 overflow-y-auto">
          <div className="flex flex-col gap-2">
            {environments === undefined && (
              <HugeiconsIcon
                icon={Loading03Icon}
                className="text-muted-foreground animate-spin"
                aria-hidden="true"
              />
            )}
            {environments !== undefined && environments.length === 0 && (
              <div className="text-muted-foreground py-2 text-xs">
                {projectCard("envNoEnvironments")}
              </div>
            )}
            {environments?.map((env) => (
              <div
                key={env._id}
                className="border-border ring-foreground/10 bg-background flex items-center gap-2 rounded-none border px-2 py-1.5 ring-1"
              >
                <span className="flex-1 text-xs">
                  <span className="font-medium">{env.name}</span>
                  <span className="text-muted-foreground ml-2">
                    {env.kind}
                    {env.dokployTarget ? ` · ${env.dokployTarget}` : ""}
                    {env.currentBranch ? ` · ${env.currentBranch}` : ""}
                  </span>
                </span>
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => void handleDelete(env)}
                  aria-label={projectCard("envDelete")}
                >
                  <HugeiconsIcon icon={Delete02Icon} aria-hidden="true" />
                </Button>
              </div>
            ))}
          </div>

          <div className="border-border flex flex-col gap-3 border-t pt-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="env-target">{projectCard("pickTarget")}</Label>
              <Select
                value={target ?? undefined}
                onValueChange={(v) =>
                  setTarget(typeof v === "string" ? v : null)
                }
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
                </SelectContent>
              </Select>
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
                onCheckedChange={(checked) =>
                  setIsPrBranchTarget(checked === true)
                }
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
                disabled={!target || loadingDokployProjects}
              >
                <SelectTrigger id="env-dokploy-project" className="w-full">
                  <SelectValue
                    placeholder={
                      loadingDokployProjects
                        ? projectCard("envLoadingProjects")
                        : projectCard("pickDokployProject")
                    }
                  >
                    {
                      dokployProjects?.find(
                        (p) => p.projectId === dokployProjectId,
                      )?.name
                    }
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
                    {
                      dokployEnvironments?.find(
                        (e) => e.environmentId === dokployEnvironmentId,
                      )?.name
                    }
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
            </div>

            {dokployEnvironmentId && applications.length === 0 && (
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
                    <SelectValue
                      placeholder={projectCard("pickNextjsService")}
                    >
                      {
                        applications.find(
                          (a) => a.applicationId === serviceId,
                        )?.name
                      }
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

            <div className="flex justify-end pt-1">
              <Button
                onClick={() => void handleSubmit()}
                disabled={!canSubmit}
              >
                {submitting ? (
                  <HugeiconsIcon
                    icon={Loading03Icon}
                    className="animate-spin"
                    aria-hidden="true"
                  />
                ) : null}
                {projectCard("addEnvironment")}
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

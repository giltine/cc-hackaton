"use client";

import { useState } from "react";
import { toast } from "sonner";
import { useMutation, useQuery } from "convex/react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Delete02Icon,
  Edit02Icon,
  Loading03Icon,
} from "@hugeicons/core-free-icons";

import { api } from "@/convex/_generated/api";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import { useTranslation } from "@/lib/hooks/useTranslation";
import { safeAwait } from "@/lib/utils";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/lib/components/shadcn/alert-dialog";
import { Button } from "@/lib/components/shadcn/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/lib/components/shadcn/dialog";

import {
  EnvironmentForm,
  type EnvironmentFormInitialValues,
} from "./EnvironmentForm";
import { ProvisionEnvironmentForm } from "./ProvisionEnvironmentForm";

type Props = {
  projectId: Id<"projects">;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

const toInitialValues = (
  env: Doc<"environments">,
): EnvironmentFormInitialValues => ({
  name: env.name,
  kind: env.kind,
  isPrBranchTarget: env.isPrBranchTarget,
  dokployTarget: env.dokployTarget ?? "",
  dokployProjectId: env.dokployProjectId,
  dokployEnvironmentId: env.dokployEnvironmentId,
  dokployNextjsServiceId: env.dokployNextjsServiceId,
});

export function EnvironmentsDialog({ projectId, open, onOpenChange }: Props) {
  const { projectCard, common } = useTranslation();

  const environments = useQuery(api.environments.listByProject, { projectId });
  const removeEnvironment = useMutation(api.environments.remove);

  const [editingId, setEditingId] = useState<Id<"environments"> | null>(null);
  const [pendingDeleteId, setPendingDeleteId] =
    useState<Id<"environments"> | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [provisionOpen, setProvisionOpen] = useState(false);

  // Reset edit state when dialog closes.
  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (!open) {
      setEditingId(null);
      setPendingDeleteId(null);
      setAddOpen(false);
      setProvisionOpen(false);
    }
  }

  const editingEnv =
    editingId !== null
      ? (environments?.find((e) => e._id === editingId) ?? null)
      : null;

  const pendingDeleteEnv =
    pendingDeleteId !== null
      ? (environments?.find((e) => e._id === pendingDeleteId) ?? null)
      : null;

  // AlertDialogAction closes the dialog on click, which fires
  // onOpenChange(false) and clears pendingDeleteId — no manual reset
  // needed here.
  const confirmDelete = async () => {
    if (!pendingDeleteEnv) return;
    const [, error] = await safeAwait(
      removeEnvironment({ id: pendingDeleteEnv._id }),
    );
    if (error) {
      toast.error(projectCard("envDeleteError"));
      return;
    }
    toast.success(projectCard("envDeleteSuccess"));
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{projectCard("environmentsDialogTitle")}</DialogTitle>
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
                      {env.isPrBranchTarget ? " · PR" : ""}
                    </span>
                  </span>
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => setEditingId(env._id)}
                    aria-label={projectCard("edit")}
                  >
                    <HugeiconsIcon icon={Edit02Icon} aria-hidden="true" />
                  </Button>
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => setPendingDeleteId(env._id)}
                    aria-label={projectCard("envDelete")}
                  >
                    <HugeiconsIcon icon={Delete02Icon} aria-hidden="true" />
                  </Button>
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setAddOpen(true)}
              >
                {common("add")}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setProvisionOpen(true)}
              >
                {projectCard("provision")}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={addOpen || editingId !== null}
        onOpenChange={(next) => {
          if (!next) {
            setAddOpen(false);
            setEditingId(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingEnv
                ? projectCard("envEditMode")
                : projectCard("envAddMode")}
            </DialogTitle>
            {editingEnv && (
              <DialogDescription>{editingEnv.name}</DialogDescription>
            )}
          </DialogHeader>
          {editingEnv ? (
            <EnvironmentForm
              key={editingEnv._id}
              projectId={projectId}
              mode="edit"
              environmentId={editingEnv._id}
              initialValues={toInitialValues(editingEnv)}
              onDoneAction={() => setEditingId(null)}
            />
          ) : (
            <EnvironmentForm
              key="add"
              projectId={projectId}
              mode="add"
              onDoneAction={() => setAddOpen(false)}
            />
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={provisionOpen} onOpenChange={setProvisionOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{projectCard("provisionFormTitle")}</DialogTitle>
            <DialogDescription>
              {projectCard("provisionEnvironment")}
            </DialogDescription>
          </DialogHeader>
          <ProvisionEnvironmentForm
            projectId={projectId}
            onDoneAction={() => setProvisionOpen(false)}
          />
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={pendingDeleteEnv !== null}
        onOpenChange={(next) => {
          if (!next) setPendingDeleteId(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {projectCard("envDeleteConfirm")}
            </AlertDialogTitle>
            {pendingDeleteEnv && (
              <AlertDialogDescription>
                {pendingDeleteEnv.name}
              </AlertDialogDescription>
            )}
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel render={<Button variant="outline" />}>
              {common("cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              render={<Button variant="destructive" />}
              onClick={() => void confirmDelete()}
            >
              {projectCard("envDelete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

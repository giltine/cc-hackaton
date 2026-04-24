"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useAction, useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Org } from "@/lib/constants/orgs";
import { useTranslation } from "@/lib/hooks/useTranslation";
import { safeAwait } from "@/lib/utils";
import { Button } from "@/lib/components/shadcn/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/lib/components/shadcn/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/lib/components/shadcn/select";

type Repo = { name: string };

type Props = {
  org: Org;
  open: boolean;
  onOpenChangeAction: (open: boolean) => void;
};

export function AddProjectDialog({ org, open, onOpenChangeAction }: Props) {
  const { common, organizations } = useTranslation();

  const listOrgRepos = useAction(api.forgejo.listOrgRepos);
  const createProject = useMutation(api.projects.create);
  const existingProjects = useQuery(api.projects.listByOrg, { org });

  const [repos, setRepos] = useState<Repo[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedRepo, setSelectedRepo] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const fetchTokenRef = useRef(0);

  const fetchRepos = useCallback(async () => {
    const token = ++fetchTokenRef.current;
    const isStale = () => fetchTokenRef.current !== token;

    setLoading(true);
    setLoadError(null);
    const [data, err] = await safeAwait(listOrgRepos({ org }));
    if (isStale()) return;
    if (err) {
      setLoadError(err.message || organizations("failedToLoad"));
      setRepos(null);
    } else {
      setRepos(data ?? []);
    }
    setLoading(false);
  }, [listOrgRepos, org, organizations]);

  useEffect(() => {
    if (!open) return;
    void (async () => {
      await fetchRepos();
    })();
    return () => {
      // Cancel any in-flight fetch (effect-triggered or retry-triggered) by
      // bumping the shared token so its stale check short-circuits.
      // eslint-disable-next-line
      fetchTokenRef.current++;
    };
  }, [open, fetchRepos]);

  const registeredNames = new Set((existingProjects ?? []).map((p) => p.repo));

  const handleSubmit = async () => {
    if (!selectedRepo) return;
    setSubmitting(true);
    setSubmitError(null);

    const [, err] = await safeAwait(
      createProject({ org, repo: selectedRepo, displayName: selectedRepo }),
    );

    setSubmitting(false);

    if (err) {
      setSubmitError(err.message || organizations("createError"));
      toast.error(organizations("createError"));
      return;
    }

    toast.success(organizations("createSuccess"));
    setSelectedRepo(null);
    onOpenChangeAction(false);
  };

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setSelectedRepo(null);
      setSubmitError(null);
    }
    onOpenChangeAction(next);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{organizations("addProject")}</DialogTitle>
          <DialogDescription>
            {organizations("addProjectDescription")}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          {loadError ? (
            <div className="space-y-2">
              <p className="text-destructive text-xs">{loadError}</p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void fetchRepos()}
              >
                {common("update")}
              </Button>
            </div>
          ) : (
            <Select
              value={selectedRepo}
              onValueChange={(value) =>
                setSelectedRepo(typeof value === "string" ? value : null)
              }
              disabled={loading || !repos || existingProjects === undefined}
            >
              <SelectTrigger className="w-full">
                <SelectValue
                  placeholder={
                    loading
                      ? organizations("loadingRepositories")
                      : existingProjects === undefined
                        ? organizations("checkingRegistered")
                        : organizations("repositoryPlaceholder")
                  }
                />
              </SelectTrigger>
              <SelectContent>
                {(repos ?? []).map((repo) => {
                  const isRegistered = registeredNames.has(repo.name);
                  return (
                    <SelectItem
                      key={repo.name}
                      value={repo.name}
                      disabled={isRegistered}
                    >
                      {isRegistered
                        ? `${repo.name} — ${organizations("alreadyRegistered")}`
                        : repo.name}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          )}

          {submitError && (
            <p className="text-destructive text-xs">{submitError}</p>
          )}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => handleOpenChange(false)}
            disabled={submitting}
            className="font-display bg-(--bg-1)"
          >
            {common("cancel")}
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={
              !selectedRepo ||
              submitting ||
              loading ||
              existingProjects === undefined
            }
            className="font-display bg-(--bg-1)"
          >
            {submitting ? common("adding") : common("add")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

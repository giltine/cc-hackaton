"use client";

import { useState, useEffect } from "react";
import { useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import {
  CheckmarkCircle01Icon,
  InformationCircleIcon,
  Attachment01Icon,
  Message01Icon,
  CodeIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { api } from "@/convex/_generated/api";
import { issueFormSchema, type IssueFormData } from "@/lib/validation";
import { safeAwait } from "@/lib/utils";
import { useTranslation } from "@/lib/hooks";
import type { Id } from "@/convex/_generated/dataModel";

import { Button } from "@/lib/components/shadcn/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/lib/components/shadcn/dialog";
import { Form } from "@/lib/components/shadcn/form";
import {
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
} from "@/lib/components/shadcn/tabs";
import { IssueFileUpload } from "./IssueFileUpload";
import { IssueComments } from "./IssueComments";
import { IssueDevSection } from "./IssueDevSection";
import { IssueDetailsForm } from "./IssueDetailsForm";

interface IssueFormDialogProps {
  issueId?: Id<"issues">;
  projectSlug?: string;
  trigger?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function IssueFormDialog({
  issueId,
  projectSlug,
  trigger,
  open: controlledOpen,
  onOpenChange: controlledOnOpenChange,
}: IssueFormDialogProps) {
  const { issues: t, common } = useTranslation();
  const [internalOpen, setInternalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isMarkingCompleted, setIsMarkingCompleted] = useState(false);
  const [editorKey, setEditorKey] = useState(0);
  const [activeTab, setActiveTab] = useState<string>("details");

  // Fetch current user using better-auth
  const currentUser = useQuery(api.auth.getCurrentUser);

  // Use controlled or uncontrolled state
  const isControlled = controlledOpen !== undefined;
  const isOpen = isControlled ? controlledOpen : internalOpen;
  const setIsOpen = isControlled ? controlledOnOpenChange! : setInternalOpen;

  const isEditMode = !!issueId;
  const isDevUser =
    (currentUser as { role?: string } | null | undefined)?.role === "dev";
  const currentUserId = currentUser?._id;

  // Fetch issue data if in edit mode
  const existingIssue = useQuery(
    api.issues.queries.getById,
    issueId ? { id: issueId } : "skip",
  );

  // Resolve project slug to project for create flow
  const project = useQuery(
    api.projects.queries.getBySlug,
    projectSlug ? { slug: projectSlug } : "skip",
  );

  const isExternalIssue = existingIssue?.source === "external";

  const createIssueMutation = useMutation(api.issues.mutations.create);
  const updateIssueMutation = useMutation(api.issues.mutations.update);

  // Check if user can mark as completed (created by current user and status is needs_checking)
  const canMarkCompleted =
    isEditMode &&
    existingIssue &&
    existingIssue.status === "needs_checking" &&
    existingIssue.createdBy === currentUserId;

  const form = useForm<IssueFormData>({
    resolver: zodResolver(issueFormSchema) as Resolver<IssueFormData>,
    defaultValues: {
      title: "",
      description: null,
      priority: "medium" as const,
    },
  });

  // Populate form when editing
  useEffect(() => {
    if (existingIssue && isEditMode && isOpen) {
      form.reset({
        title: existingIssue.title,
        description: existingIssue.content || null,
        priority: existingIssue.priority as "low" | "medium" | "high",
      });
      // Force LexicalEditor to remount with new content
      // Use queueMicrotask to defer state update and avoid cascading renders
      queueMicrotask(() => {
        setEditorKey((prev) => prev + 1);
      });
    }
  }, [existingIssue, isEditMode, isOpen, form]);

  const onSubmit = async (data: IssueFormData) => {
    setIsSubmitting(true);

    if (isEditMode && issueId) {
      // Update existing issue
      const updatePayload = {
        id: issueId,
        title: data.title,
        content: data.description || {
          root: {
            children: [],
            direction: "ltr",
            format: "",
            indent: 0,
            type: "root" as const,
            version: 1,
          },
        },
        priority: data.priority,
      };

      const [, error] = await safeAwait(updateIssueMutation(updatePayload));

      setIsSubmitting(false);

      if (error) {
        console.error("Failed to update issue:", error);
        toast.error(t("updateError"));
        return;
      }

      toast.success(t("updateSuccess"));
      setIsOpen(false);
    } else {
      // Create new issue
      if (!project?._id) {
        toast.error(t("createError"));
        setIsSubmitting(false);
        return;
      }

      const [, error] = await safeAwait(
        createIssueMutation({
          title: data.title,
          content: data.description || {
            root: {
              children: [],
              direction: "ltr",
              format: "",
              indent: 0,
              type: "root" as const,
              version: 1,
            },
          },
          status: "todo",
          priority: data.priority,
          projectId: project._id,
          createdBy: currentUserId ?? "",
        }),
      );

      setIsSubmitting(false);

      if (error) {
        console.error("Failed to create issue:", error);
        toast.error(t("createError"));
        return;
      }

      toast.success(t("createSuccess"));
      form.reset();
      setEditorKey((prev) => prev + 1);
      setIsOpen(false);
    }
  };

  const handleMarkAsCompleted = async () => {
    if (!issueId) return;

    setIsMarkingCompleted(true);

    const [, error] = await safeAwait(
      updateIssueMutation({
        id: issueId,
        status: "done",
      }),
    );

    setIsMarkingCompleted(false);

    if (error) {
      console.error("Failed to mark issue as completed:", error);
      toast.error(t("markAsCompletedError"));
      return;
    }

    toast.success(t("markAsCompletedSuccess"));
    setIsOpen(false);
  };

  const handleDialogClose = (open: boolean) => {
    setIsOpen(open);
    if (!open) {
      // Reset form when closing
      if (!isEditMode) {
        form.reset({
          title: "",
          description: null,
          priority: "medium" as const,
        });
      }
      // Reset to details tab
      setActiveTab("details");
    }
  };

  const dialogContent = (
    <DialogContent className="sm:max-w-175 max-h-[90vh] flex flex-col top-[5vh] translate-y-0">
      <DialogHeader>
        <DialogTitle>
          {isEditMode ? t("editIssue") : t("createIssue")}
        </DialogTitle>
      </DialogHeader>

      <Tabs
        value={activeTab}
        onValueChange={setActiveTab}
        className="flex-1 flex flex-col overflow-hidden"
      >
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="details">
            <div className="flex items-center gap-2">
              <HugeiconsIcon
                icon={InformationCircleIcon}
                strokeWidth={2}
                size={16}
              />
              <span className="hidden sm:block">{t("details")}</span>
            </div>
          </TabsTrigger>
          <TabsTrigger value="files">
            <div className="flex items-center gap-2">
              <HugeiconsIcon
                icon={Attachment01Icon}
                strokeWidth={2}
                size={16}
              />
              <span className="hidden sm:block">{t("files")}</span>
            </div>
          </TabsTrigger>
          <TabsTrigger value="comments" disabled={!isEditMode}>
            <div className="flex items-center gap-2">
              <HugeiconsIcon icon={Message01Icon} strokeWidth={2} size={16} />
              <span className="hidden sm:block">{t("comments")}</span>
            </div>
          </TabsTrigger>
          <TabsTrigger value="dev" disabled={!isEditMode || !isDevUser}>
            <div className="flex items-center gap-2">
              <HugeiconsIcon icon={CodeIcon} strokeWidth={2} size={16} />
              <span className="hidden sm:block">{t("devSection")}</span>
            </div>
          </TabsTrigger>
        </TabsList>

        <div className="flex-1 overflow-y-auto mt-4">
          <TabsContent value="details" className="mt-0">
            <Form {...form}>
              <form
                onSubmit={form.handleSubmit(onSubmit)}
                className="space-y-4"
              >
                <IssueDetailsForm
                  form={form}
                  editorKey={editorKey}
                  readOnlyContent={isExternalIssue}
                />

                <DialogFooter>
                  {canMarkCompleted && (
                    <Button
                      type="button"
                      variant="success"
                      onClick={handleMarkAsCompleted}
                      disabled={isMarkingCompleted || isSubmitting}
                      className="mr-auto"
                    >
                      <HugeiconsIcon
                        icon={CheckmarkCircle01Icon}
                        strokeWidth={2}
                        size={16}
                        className="mr-2"
                      />
                      {isMarkingCompleted
                        ? t("markingAsCompleted")
                        : t("markAsCompleted")}
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setIsOpen(false)}
                    disabled={isSubmitting || isMarkingCompleted}
                  >
                    {common("cancel")}
                  </Button>
                  <Button
                    type="submit"
                    disabled={isSubmitting || isMarkingCompleted}
                    className="normal-case"
                  >
                    {isSubmitting
                      ? common("saving")
                      : isEditMode
                        ? common("save")
                        : common("create")}
                  </Button>
                </DialogFooter>
              </form>
            </Form>
          </TabsContent>

          <TabsContent value="files" className="mt-0">
            <IssueFileUpload issueId={issueId} disabled={isSubmitting} />
          </TabsContent>

          {isEditMode && issueId && (
            <>
              <TabsContent value="comments" className="mt-0">
                <IssueComments issueId={issueId} />
              </TabsContent>

              {isDevUser && (
                <TabsContent value="dev" className="mt-0">
                  <IssueDevSection
                    issueId={issueId}
                    currentStatus={existingIssue?.status || "todo"}
                  />
                </TabsContent>
              )}
            </>
          )}
        </div>
      </Tabs>
    </DialogContent>
  );

  // If no trigger provided (controlled externally), just return the dialog content
  if (!trigger) {
    return (
      <Dialog open={isOpen} onOpenChange={handleDialogClose}>
        {dialogContent}
      </Dialog>
    );
  }

  // Otherwise render with trigger
  return (
    <Dialog open={isOpen} onOpenChange={handleDialogClose}>
      <DialogTrigger nativeButton={false} render={<div></div>}>
        {trigger}
      </DialogTrigger>
      {dialogContent}
    </Dialog>
  );
}

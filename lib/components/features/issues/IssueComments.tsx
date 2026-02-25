"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { LexicalEditor, LexicalReader } from "@/lib/components";
import { Button } from "@/lib/components/shadcn/button";
import { ScrollArea } from "@/lib/components/shadcn/scroll-area";
import { Loading01Icon, SentIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { safeAwait } from "@/lib/utils/safeAwait";
import { toast } from "sonner";
import { useTranslation } from "@/lib/hooks";
import type { LexicalContent } from "@/lib/validation";

interface IssueCommentsProps {
  issueId: Id<"issues">;
}

export function IssueComments({ issueId }: IssueCommentsProps) {
  const { issues: t, common } = useTranslation();
  const [comment, setComment] = useState<LexicalContent | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editorKey, setEditorKey] = useState(0);

  const comments = useQuery(api.issues.queries.getCommentsByIssueId, {
    issueId,
  });
  const createComment = useMutation(api.issues.mutations.createComment);

  const handleSubmit = async () => {
    if (!comment) return;

    setIsSubmitting(true);

    const [, error] = await safeAwait(
      createComment({
        issueId,
        comment,
      }),
    );

    setIsSubmitting(false);

    if (error) {
      console.error("Failed to create comment:", error);
      toast.error("Failed to add comment");
      return;
    }

    toast.success("Comment added");
    setComment(null);
    setEditorKey((prev) => prev + 1);
  };

  const hasContent = comment && JSON.stringify(comment).length > 50;

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <LexicalEditor
          key={editorKey}
          content={comment}
          onChange={(value) => setComment(value as LexicalContent)}
          namespace="issue-comment"
          placeholder={t("writeAComment")}
          className="min-h-24"
        />
        <div className="flex justify-end mt-2">
          <Button
            onClick={handleSubmit}
            disabled={!hasContent || isSubmitting}
            size="sm"
          >
            {isSubmitting ? (
              <HugeiconsIcon
                icon={Loading01Icon}
                strokeWidth={2}
                size={16}
                className="animate-spin mr-2"
              />
            ) : (
              <HugeiconsIcon
                icon={SentIcon}
                strokeWidth={2}
                size={16}
                className="mr-2"
              />
            )}
            {common("send")}
          </Button>
        </div>
      </div>

      <div className="space-y-3">
        {comments === undefined ? (
          <div className="flex justify-center p-4">
            <HugeiconsIcon
              icon={Loading01Icon}
              strokeWidth={2}
              size={24}
              className="animate-spin text-muted-foreground"
            />
          </div>
        ) : comments.length === 0 ? (
          t("noComments")
        ) : (
          <ScrollArea className="h-[calc(100vh-32rem)]">
            <div className="space-y-2">
              {comments.map((comment) => (
                <div
                  key={comment._id}
                  className="bg-popover p-2 rounded-md shadow-sm"
                >
                  <div className="flex items-start gap-3">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-2 px-2">
                        <span className="text-xs font-medium">
                          {comment.authorName}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {new Date(comment._creationTime).toLocaleString()}
                        </span>
                      </div>
                      <LexicalReader
                        content={comment.content}
                        namespace={`comment-${comment._id}`}
                        className="px-2"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </ScrollArea>
        )}
      </div>
    </div>
  );
}

"use client";

import { useState, useTransition } from "react";
import { useDropzone } from "react-dropzone";
import {
  Upload01Icon,
  Cancel01Icon,
  Loading01Icon,
  File01Icon,
  Doc01Icon,
  Csv01Icon,
  Image01Icon,
  Download01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@/lib/components/shadcn/button";
import { Card, CardContent } from "@/lib/components/shadcn/card";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { safeAwait } from "@/lib/utils/safeAwait";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/lib/hooks";
import { toast } from "sonner";

const ACCEPTED_FILE_TYPES = {
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
  "image/webp": [".webp"],
  "application/pdf": [".pdf"],
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [
    ".docx",
  ],
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [
    ".xlsx",
  ],
};

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 20MB
const MAX_FILES = 10;

interface IssueFileUploadProps {
  issueId?: Id<"issues">;
  disabled?: boolean;
}

const getFileIcon = (type: string) => {
  if (type.startsWith("image/")) return Image01Icon;
  if (type.includes("pdf")) return Doc01Icon;
  if (type.includes("spreadsheet") || type.includes("xlsx"))
    return Csv01Icon;
  if (type.includes("wordprocessing") || type.includes("docx")) return Doc01Icon;
  return File01Icon;
};

const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
};

export function IssueFileUpload({
  issueId,
  disabled = false,
}: IssueFileUploadProps) {
  const { issues: t, common } = useTranslation();
  const [isLoading, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const generateUploadUrl = useMutation(api.storage.generateUploadUrl);
  const addFile = useMutation(api.issues.mutations.addFile);
  const removeFileMutation = useMutation(api.issues.mutations.removeFile);

  // Fetch files for this issue
  const files = useQuery(
    api.issues.queries.getFilesByIssueId,
    issueId ? { issueId } : "skip",
  );

  // Fetch file URLs for all files
  const fileUrls = useQuery(
    api.issues.queries.getFileUrls,
    issueId && files ? { issueId } : "skip",
  );

  const uploadFileToConvex = async (file: File): Promise<Id<"_storage">> => {
    const uploadUrl = await generateUploadUrl();

    const result = await fetch(uploadUrl, {
      method: "POST",
      headers: { "Content-Type": file.type },
      body: file,
    });

    if (!result.ok) {
      const errorText = await result.text();
      throw new Error(`Upload failed: ${result.status} ${errorText}`);
    }

    const { storageId } = await result.json();
    return storageId as Id<"_storage">;
  };

  const onDrop = (acceptedFiles: File[]) => {
    if (!issueId) {
      setError("Please save the issue first before uploading files");
      return;
    }

    const currentFileCount = files?.length || 0;
    if (currentFileCount + acceptedFiles.length > MAX_FILES) {
      setError(`Maximum ${MAX_FILES} files allowed`);
      return;
    }

    setError(null);

    startTransition(async () => {
      for (const file of acceptedFiles) {
        // Validate file size
        if (file.size > MAX_FILE_SIZE) {
          setError(
            `File ${file.name} exceeds ${formatFileSize(MAX_FILE_SIZE)} limit`,
          );
          continue;
        }

        // Upload file
        const [storageId, uploadError] = await safeAwait(
          uploadFileToConvex(file),
        );

        if (uploadError || !storageId) {
          console.error("Upload failed:", uploadError);
          setError(`Failed to upload ${file.name}`);
          continue;
        }

        // Save file metadata
        const [, saveError] = await safeAwait(
          addFile({
            issueId,
            storageId,
            name: file.name,
            size: file.size,
            mimeType: file.type,
          }),
        );

        if (saveError) {
          console.error("Failed to save file metadata:", saveError);
          setError(`Failed to save ${file.name}`);
          continue;
        }
      }

      toast.success("Files uploaded successfully");
    });
  };

  const handleDownload = (fileId: Id<"issueFiles">) => {
    const file = files?.find((f) => f._id === fileId);
    if (!file) return;

    const url = fileUrls?.[fileId];
    if (!url) {
      toast.error("Failed to get file URL");
      return;
    }

    // Open in new tab (for PDFs and images) or download (for other files)
    window.open(url, "_blank");
  };

  const handleRemove = async (fileId: Id<"issueFiles">) => {
    const [, error] = await safeAwait(removeFileMutation({ id: fileId }));

    if (error) {
      console.error("Failed to remove file:", error);
      toast.error("Failed to remove file");
    } else {
      toast.success("File removed");
    }
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: ACCEPTED_FILE_TYPES,
    maxFiles: MAX_FILES - (files?.length || 0),
    multiple: true,
    disabled:
      disabled || isLoading || !issueId || (files?.length || 0) >= MAX_FILES,
  });

  if (!issueId) {
    return (
      <Card className="border-2 border-dashed rounded-lg">
        <CardContent className="flex flex-col items-center justify-center gap-2 p-6">
          <p className="text-sm text-muted-foreground text-center">
            {t("saveFirst")}
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {(files?.length || 0) < MAX_FILES && (
        <Card
          {...getRootProps()}
          className={cn(
            "border-2 border-dashed rounded-lg cursor-pointer transition-colors",
            "hover:border-primary/50 hover:bg-muted/50",
            isDragActive && "border-primary bg-muted/50",
            (isLoading || disabled) && "pointer-events-none opacity-70",
            error && "border-destructive",
          )}
        >
          <CardContent className="flex flex-col items-center justify-center gap-2 p-6">
            {isLoading ? (
              <HugeiconsIcon icon={Loading01Icon} strokeWidth={2} size={24} className="animate-spin text-muted-foreground" />
            ) : (
              <HugeiconsIcon icon={Upload01Icon} strokeWidth={2} size={24} className="text-muted-foreground" />
            )}
            <p className="text-sm text-muted-foreground text-center">
              {isLoading
                ? common("processing")
                : isDragActive
                  ? t("dropFilesHere")
                  : t("clickOrDragFilesToUpload")}
            </p>
            <p className="text-xs text-muted-foreground">
              {t("fileTypes")} (max {formatFileSize(MAX_FILE_SIZE)})
            </p>
            <input {...getInputProps()} />
          </CardContent>
        </Card>
      )}

      {error && <p className="text-sm text-destructive">{error}</p>}

      {files === undefined ? (
        <div className="flex justify-center p-4">
          <HugeiconsIcon icon={Loading01Icon} strokeWidth={2} size={24} className="animate-spin text-muted-foreground" />
        </div>
      ) : files.length === 0 ? (
        <Card>
          <CardContent className="p-6 text-center text-sm text-muted-foreground">
            {t("noFilesUploaded")}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2">
          {files.map((file) => {
            const fileIcon = getFileIcon(file.mimeType);
            return (
              <Card key={file._id} className="relative">
                <CardContent className="flex items-center gap-3 p-3">
                  <HugeiconsIcon icon={fileIcon} strokeWidth={2} size={20} className="text-muted-foreground shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{file.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatFileSize(file.size)}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="shrink-0"
                    onClick={() => handleDownload(file._id)}
                    disabled={disabled}
                    title="Download"
                  >
                    <HugeiconsIcon icon={Download01Icon} strokeWidth={2} size={16} />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="shrink-0"
                    onClick={() => handleRemove(file._id)}
                    disabled={disabled}
                    title="Remove"
                  >
                    <HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} size={16} />
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

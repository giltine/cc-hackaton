"use client";

import { useState } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useRouter } from "next/navigation";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/lib/components/shadcn/dialog";
import { Button } from "@/lib/components/shadcn/button";
import { Card } from "@/lib/components/shadcn/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/lib/components/shadcn/select";
import { Label } from "@/lib/components/shadcn/label";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  BulbIcon,
  BubbleChatIcon,
  ArrowLeft01Icon,
} from "@hugeicons/core-free-icons";
import type { Id } from "@/convex/_generated/dataModel";

type Step = "type" | "confirm";

interface NewChatDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function NewChatDialog({ open, onOpenChange }: NewChatDialogProps) {
  const router = useRouter();
  const [step, setStep] = useState<Step>("type");
  const [selectedType, setSelectedType] = useState<"planning" | "general" | null>(null);
  const [selectedProjectId, setSelectedProjectId] = useState<Id<"projects"> | undefined>();

  const chatTypes = useQuery(api.chats.queries.listChatTypes);
  const projects = useQuery(api.projects.list);
  const createChat = useMutation(api.chats.mutations.create);

  const handleTypeSelect = (typeSlug: "planning" | "general") => {
    setSelectedType(typeSlug);
    setStep("confirm");
  };

  const handleBack = () => {
    setStep("type");
  };

  const handleCreate = async () => {
    if (!selectedType) return;

    try {
      const chatId = await createChat({
        typeSlug: selectedType,
        projectId: selectedProjectId,
      });
      onOpenChange(false);
      // Reset state
      setStep("type");
      setSelectedType(null);
      setSelectedProjectId(undefined);
      // Navigate to the new chat
      router.push(`/in/chats/${chatId}`);
    } catch (error) {
      console.error("Failed to create chat:", error);
    }
  };

  const handleOpenChange = (newOpen: boolean) => {
    if (!newOpen) {
      // Reset state when closing
      setStep("type");
      setSelectedType(null);
      setSelectedProjectId(undefined);
    }
    onOpenChange(newOpen);
  };

  const selectedChatType = chatTypes?.find((t) => t.slug === selectedType);

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-[500px]">
        {step === "type" && (
          <>
            <DialogHeader>
              <DialogTitle>New Chat</DialogTitle>
              <DialogDescription>
                Choose the type of conversation you want to start
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              {chatTypes === undefined ? (
                <div className="text-center text-muted-foreground">Loading...</div>
              ) : (
                chatTypes.map((chatType) => {
                  const icon = chatType.slug === "planning" ? BulbIcon : BubbleChatIcon;
                  return (
                    <Card
                      key={chatType._id}
                      className="p-4 cursor-pointer hover:bg-accent/50 transition-colors"
                      onClick={() => handleTypeSelect(chatType.slug as "planning" | "general")}
                    >
                      <div className="flex items-start gap-3">
                        <HugeiconsIcon icon={icon} size={24} className="mt-1 shrink-0" />
                        <div className="flex-1">
                          <h3 className="font-semibold mb-1">{chatType.label}</h3>
                          <p className="text-sm text-muted-foreground">
                            {chatType.description}
                          </p>
                        </div>
                      </div>
                    </Card>
                  );
                })
              )}
            </div>
          </>
        )}

        {step === "confirm" && selectedChatType && (
          <>
            <DialogHeader>
              <DialogTitle>Start {selectedChatType.label} Chat</DialogTitle>
              <DialogDescription>
                Optionally link this chat to a project
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="project">Project (optional)</Label>
                <Select
                  value={selectedProjectId}
                  onValueChange={(value) => setSelectedProjectId(value as Id<"projects">)}
                >
                  <SelectTrigger id="project">
                    <SelectValue placeholder="Select a project" />
                  </SelectTrigger>
                  <SelectContent>
                    {projects === undefined ? (
                      <SelectItem value="loading" disabled>
                        Loading...
                      </SelectItem>
                    ) : (
                      projects.map((project) => (
                        <SelectItem key={project._id} value={project._id}>
                          {project.displayName}
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="flex justify-between">
              <Button variant="outline" onClick={handleBack}>
                <HugeiconsIcon icon={ArrowLeft01Icon} />
                Back
              </Button>
              <Button onClick={handleCreate}>Start Chat</Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

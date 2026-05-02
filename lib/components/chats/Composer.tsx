"use client";

import { useState, useRef, useEffect } from "react";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import type { FunctionReturnType } from "convex/server";
import { Button } from "@/lib/components/shadcn/button";
import { Textarea } from "@/lib/components/shadcn/textarea";
import { toast } from "sonner";
import { HugeiconsIcon } from "@hugeicons/react";
import { SentIcon } from "@hugeicons/core-free-icons";

type Message = FunctionReturnType<typeof api.chats.messages.byChat>[number];

type Props = {
  chatId: Id<"chats">;
  messages: Message[];
};

export function Composer({ chatId, messages }: Props) {
  const [text, setText] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const sendMessage = useMutation(api.chats.messages.send);

  // Check if we should disable sending
  const hasRunningMessage = messages.some((m) => m.status === "running");
  const lastMessage = messages[messages.length - 1];
  const waitingForResponse =
    lastMessage?.role === "user" &&
    !messages.some(
      (m, idx) =>
        idx > messages.indexOf(lastMessage) && m.role === "assistant",
    );

  const disabled = hasRunningMessage || waitingForResponse;

  const handleSend = async () => {
    const trimmed = text.trim();
    if (!trimmed || disabled) return;

    setText("");
    
    try {
      await sendMessage({ chatId, text: trimmed });
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to send message",
      );
      // Restore the text on error
      setText(trimmed);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      void handleSend();
    }
  };

  // Auto-resize textarea
  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    textarea.style.height = "auto";
    textarea.style.height = `${textarea.scrollHeight}px`;
  }, [text]);

  return (
    <div className="border-t bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container mx-auto px-4 py-4">
        <div className="flex gap-2 items-end">
          <Textarea
            ref={textareaRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              disabled
                ? "Waiting for response…"
                : "Type your message… (Cmd/Ctrl+Enter to send)"
            }
            disabled={disabled}
            className="min-h-[60px] max-h-[200px] resize-none"
            rows={1}
          />
          <Button
            onClick={() => void handleSend()}
            disabled={disabled || !text.trim()}
            size="icon"
            className="shrink-0"
          >
            <HugeiconsIcon icon={SentIcon} size={18} />
          </Button>
        </div>
      </div>
    </div>
  );
}

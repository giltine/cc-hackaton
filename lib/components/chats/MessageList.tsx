"use client";

import { useEffect, useRef } from "react";
import type { FunctionReturnType } from "convex/server";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import ReactMarkdown from "react-markdown";
import { ToolCallCard } from "./ToolCallCard";
import { SpawnedBatchRunCard } from "./SpawnedBatchRunCard";
import { ProposalCard } from "./ProposalCard";
import { cn } from "@/lib/utils";
import { Alert, AlertDescription } from "@/lib/components/shadcn/alert";
import { HugeiconsIcon } from "@hugeicons/react";
import { Loading03Icon } from "@hugeicons/core-free-icons";
import { useQuery } from "convex/react";

type Message = FunctionReturnType<typeof api.chats.messages.byChat>[number];

type Props = {
  chatId: Id<"chats">;
  messages: Message[];
};

export function MessageList({ chatId, messages }: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const prevMessageCountRef = useRef(messages.length);

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    if (messages.length > prevMessageCountRef.current) {
      scrollRef.current?.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: "smooth",
      });
    }
    prevMessageCountRef.current = messages.length;
  }, [messages.length]);

  if (messages.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center p-4">
        <p className="text-muted-foreground text-center">
          No messages yet. Start the conversation below.
        </p>
      </div>
    );
  }

  const hasRunningMessage = messages.some((m) => m.status === "running");

  return (
    <div
      ref={scrollRef}
      className="flex-1 overflow-y-auto p-4 space-y-4 scroll-smooth"
    >
      {messages.map((message) => (
        <MessageBubble key={message._id} message={message} />
      ))}
      {hasRunningMessage && (
        <div className="flex items-center gap-2 text-muted-foreground text-sm">
          <HugeiconsIcon
            icon={Loading03Icon}
            size={16}
            className="animate-spin"
          />
          <span>Agent working…</span>
        </div>
      )}
    </div>
  );
}

function MessageBubble({ message }: { message: Message }) {
  const isUser = message.role === "user";

  if (message.status === "error") {
    return (
      <Alert variant="destructive">
        <AlertDescription>
          {message.errorMessage || "An error occurred"}
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <div
      className={cn(
        "flex",
        isUser ? "justify-end" : "justify-start",
      )}
    >
      <div
        className={cn(
          "max-w-[80%] rounded-lg px-4 py-3 space-y-3",
          isUser
            ? "bg-primary text-primary-foreground"
            : "bg-muted",
        )}
      >
        {message.content.map((block, idx) => (
          <ContentBlock
            key={idx}
            block={block}
            allBlocks={message.content}
            isUser={isUser}
          />
        ))}
        {!isUser && message.spawnedBatchRunId && (
          <SpawnedBatchRunCard batchRunId={message.spawnedBatchRunId} />
        )}
        {!isUser && <MessageProposals messageId={message._id} />}
      </div>
    </div>
  );
}

type ContentBlock = Message["content"][number];

function ContentBlock({
  block,
  allBlocks,
  isUser,
}: {
  block: ContentBlock;
  allBlocks: ContentBlock[];
  isUser: boolean;
}) {
  if (block.type === "text") {
    return (
      <div
        className={cn(
          "prose prose-sm max-w-none",
          isUser
            ? "prose-invert"
            : "prose-slate dark:prose-invert",
        )}
      >
        <ReactMarkdown>{block.text}</ReactMarkdown>
      </div>
    );
  }

  if (block.type === "tool_use") {
    // Find the matching tool_result
    const result = allBlocks.find(
      (b) => b.type === "tool_result" && b.toolUseId === block.id,
    ) as Extract<ContentBlock, { type: "tool_result" }> | undefined;

    return (
      <ToolCallCard
        toolUse={block}
        toolResult={result}
      />
    );
  }

  // tool_result blocks are rendered inline with their tool_use, so skip them here
  if (block.type === "tool_result") {
    return null;
  }

  return null;
}


function MessageProposals({ messageId }: { messageId: Id<"messages"> }) {
  const proposals = useQuery(api.batchProposals.byMessage, { messageId });

  if (!proposals || proposals.length === 0) {
    return null;
  }

  return (
    <div className="space-y-2 mt-3">
      {proposals.map((proposal) => (
        <ProposalCard key={proposal._id} proposal={proposal} />
      ))}
    </div>
  );
}

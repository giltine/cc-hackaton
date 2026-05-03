"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { ChatHeader } from "./ChatHeader";
import { MessageList } from "./MessageList";
import { Composer } from "./Composer";
import { Skeleton } from "@/lib/components/shadcn/skeleton";

type Props = {
  chatId: Id<"chats">;
};

export function ChatDetailClient({ chatId }: Props) {
  const chat = useQuery(api.chats.queries.byId, { id: chatId });
  const messages = useQuery(api.chats.messages.byChat, { chatId });

  if (chat === undefined || messages === undefined) {
    return <ChatDetailSkeleton />;
  }

  if (!chat) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <p className="text-muted-foreground">Chat not found</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-[calc(100vh-12rem)]">
      <ChatHeader chat={chat} />
      <MessageList chatId={chatId} messages={messages} />
      <Composer chatId={chatId} messages={messages} />
    </div>
  );
}

function ChatDetailSkeleton() {
  return (
    <div className="flex flex-col h-[calc(100vh-4rem)]">
      <div className="border-b p-4">
        <div className="flex items-center gap-3">
          <Skeleton className="h-6 w-64" />
          <Skeleton className="h-5 w-20" />
        </div>
      </div>
      <div className="flex-1 p-4 space-y-4">
        <Skeleton className="h-20 w-3/4" />
        <Skeleton className="h-20 w-3/4 ml-auto" />
        <Skeleton className="h-20 w-3/4" />
      </div>
      <div className="border-t p-4">
        <Skeleton className="h-24 w-full" />
      </div>
    </div>
  );
}

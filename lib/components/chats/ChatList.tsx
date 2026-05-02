"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Button } from "@/lib/components/shadcn/button";
import { Card } from "@/lib/components/shadcn/card";
import { Skeleton } from "@/lib/components/shadcn/skeleton";
import { Badge } from "@/lib/components/shadcn/badge";
import { HugeiconsIcon } from "@hugeicons/react";
import { PlusSignIcon } from "@hugeicons/core-free-icons";
import { useState } from "react";
import { NewChatDialog } from "./NewChatDialog";
import { formatDistanceToNow } from "date-fns";

export function ChatList() {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const chatsResult = useQuery(api.chats.queries.list, {});

  if (chatsResult === undefined) {
    return <ChatListSkeleton />;
  }

  const chats = chatsResult.page;

  if (chats.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
        <div className="text-center space-y-2">
          <h2 className="text-2xl font-semibold">No chats yet</h2>
          <p className="text-muted-foreground">
            Start a conversation with Bob to get help with your projects
          </p>
        </div>
        <Button size="lg" onClick={() => setIsDialogOpen(true)}>
          <HugeiconsIcon icon={PlusSignIcon} />
          New Chat
        </Button>
        <NewChatDialog open={isDialogOpen} onOpenChange={setIsDialogOpen} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">Chats</h1>
        <Button onClick={() => setIsDialogOpen(true)}>
          <HugeiconsIcon icon={PlusSignIcon} />
          New Chat
        </Button>
      </div>

      <div className="space-y-2">
        {chats.map((chat) => (
          <Card
            key={chat._id}
            className="p-4 hover:bg-accent/50 transition-colors cursor-pointer"
            onClick={() => {
              window.location.href = `/in/chats/${chat._id}`;
            }}
          >
            <div className="flex items-start gap-3">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <h3 className="font-semibold truncate">{chat.title}</h3>
                  {chat.chatType && (
                    <Badge variant="outline" className="shrink-0">
                      {chat.chatType.label}
                    </Badge>
                  )}
                  {chat.project && (
                    <Badge variant="secondary" className="shrink-0">
                      {chat.project.displayName}
                    </Badge>
                  )}
                </div>
                {chat.lastMessagePreview && (
                  <p className="text-sm text-muted-foreground truncate">
                    {chat.lastMessagePreview}
                  </p>
                )}
              </div>
              <div className="text-xs text-muted-foreground shrink-0">
                {formatDistanceToNow(chat.lastMessageAt, { addSuffix: true })}
              </div>
            </div>
          </Card>
        ))}
      </div>

      <NewChatDialog open={isDialogOpen} onOpenChange={setIsDialogOpen} />
    </div>
  );
}

function ChatListSkeleton() {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Skeleton className="h-9 w-32" />
        <Skeleton className="h-10 w-32" />
      </div>
      <div className="space-y-2">
        {[1, 2, 3, 4, 5].map((i) => (
          <Card key={i} className="p-4">
            <div className="flex items-start gap-3">
              <div className="flex-1 space-y-2">
                <div className="flex items-center gap-2">
                  <Skeleton className="h-5 w-48" />
                  <Skeleton className="h-5 w-20" />
                </div>
                <Skeleton className="h-4 w-full" />
              </div>
              <Skeleton className="h-4 w-16" />
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

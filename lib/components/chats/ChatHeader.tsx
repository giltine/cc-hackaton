"use client";

import type { FunctionReturnType } from "convex/server";
import { api } from "@/convex/_generated/api";
import { Badge } from "@/lib/components/shadcn/badge";

type Chat = NonNullable<FunctionReturnType<typeof api.chats.queries.byId>>;

type Props = {
  chat: Chat;
};

export function ChatHeader({ chat }: Props) {
  return (
    <div className="border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container mx-auto px-4 py-4">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-semibold truncate">{chat.title}</h1>
          {chat.chatType && (
            <Badge variant="outline" className="shrink-0">
              {chat.chatType.icon && (
                <span className="mr-1">{chat.chatType.icon}</span>
              )}
              {chat.chatType.label}
            </Badge>
          )}
          {chat.project && (
            <Badge variant="secondary" className="shrink-0">
              {chat.project.displayName}
            </Badge>
          )}
        </div>
      </div>
    </div>
  );
}

import { notFound } from "next/navigation";
import { preloadQuery } from "convex/nextjs";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { ChatDetailClient } from "@/lib/components/chats/ChatDetailClient";

type Props = {
  params: Promise<{ id: string }>;
};

export default async function ChatDetailPage({ params }: Props) {
  const { id } = await params;

  // Validate the ID format
  // if (!id.startsWith("j")) {
  //   notFound();
  // }

  const chatId = id as Id<"chats">;

  // Preload the chat data
  const preloadedChat = await preloadQuery(api.chats.queries.byId, {
    id: chatId,
  });

  const chat = preloadedChat._valueJSON;

  if (!chat) {
    notFound();
  }

  return <ChatDetailClient chatId={chatId} />;
}

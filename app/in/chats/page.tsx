import { AdminPageWrapper, ChatList } from "@/lib/components";

export default function ChatsPage() {
  return (
    <AdminPageWrapper className="max-w-6xl">
      <ChatList />
    </AdminPageWrapper>
  );
}

import { AdminPageWrapper, ChatList } from "@/lib/components";

export default function ChatsPage() {
  return (
    <AdminPageWrapper className="max-w-5xl">
      <ChatList />
    </AdminPageWrapper>
  );
}

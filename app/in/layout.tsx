import {
  SidebarProvider,
  SidebarTrigger,
} from "@/lib/components/shadcn/sidebar";
import { ConnectionStatusIndicator, TempSidebar } from "@/lib/components";
export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <SidebarProvider>
      <ConnectionStatusIndicator />
      <TempSidebar />
      <main className="w-full bg-background">
        <SidebarTrigger />
        {children}
      </main>
    </SidebarProvider>
  );
}

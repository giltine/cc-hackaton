import {
  SidebarProvider,
  SidebarTrigger,
} from "@/lib/components/shadcn/sidebar";
import {
  AuthGate,
  ConnectionStatusIndicator,
  CcSidebar,
} from "@/lib/components";
export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <SidebarProvider>
      <ConnectionStatusIndicator />
      <CcSidebar />
      <main className="w-full bg-background">
        <SidebarTrigger />
        <AuthGate>{children}</AuthGate>
      </main>
    </SidebarProvider>
  );
}

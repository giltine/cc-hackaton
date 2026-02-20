import { CalendarIcon, LogoutCircle01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@/lib/components/shadcn/button";
import { Skeleton } from "@/lib/components/shadcn/skeleton";
import {
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
} from "@/lib/components/shadcn/sidebar";

// Skeleton menu items matching the actual structure
const skeletonItems = [
  {
    icon: CalendarIcon,
  },
];

export function SidebarContentSkeleton() {
  return (
    <>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {skeletonItems.map((item, index) => (
                <SidebarMenuItem key={index}>
                  <SidebarMenuButton render={<div />}>
                    <Button
                      variant="sidebar-item"
                      className="pointer-events-none"
                    >
                      <HugeiconsIcon
                        icon={item.icon}
                        size={16}
                        strokeWidth={1}
                        className="opacity-50"
                      />
                      <Skeleton className="h-4 w-20" />
                    </Button>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu className="divide-y border-t">
          <SidebarMenuItem>
            <SidebarMenuButton render={<div />}>
              <Button variant="sidebar-item" className="pointer-events-none">
                <HugeiconsIcon
                  icon={LogoutCircle01Icon}
                  size={16}
                  strokeWidth={1}
                  className="opacity-50"
                />
                <Skeleton className="h-4 w-16" />
              </Button>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </>
  );
}

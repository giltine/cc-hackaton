"use client";

import {
  LogoutCircle01Icon,
  Home02Icon,
  Factory02Icon,
  // SkullIcon,
  // Calendar03Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";
import { useTranslation } from "@/lib/hooks/useTranslation";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";

import {
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  useSidebar,
} from "@/lib/components/shadcn/sidebar";

export function CcSidebarContent() {
  const { setOpenMobile } = useSidebar();
  const { routes, navigation, auth } = useTranslation();

  // Pre-fetch the id_token while user is logged in
  const idToken = useQuery(api.auth.getKeycloakIdToken);

  const handleLogout = async () => {
    // Build Keycloak logout URL
    const issuerUrl = process.env.NEXT_PUBLIC_AUTH_KEYCLOAK_ISSUER;
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
    const logOutUrl = new URL(`${issuerUrl}/protocol/openid-connect/logout`);

    if (idToken) {
      logOutUrl.searchParams.set("id_token_hint", idToken);
    }
    logOutUrl.searchParams.set("post_logout_redirect_uri", `${siteUrl}/signin`);

    // Sign out of Better Auth (clears local session)
    await authClient.signOut();

    // Redirect to Keycloak to terminate the SSO session
    window.location.href = logOutUrl.toString();
  };

  // Menu items.
  const items = [
    {
      title: routes("home"),
      url: "/in",
      icon: Home02Icon,
    },
  ];

  const systems = [
    // {
    //   title: "Giltine",
    //   url: "/in/giltine",
    //   icon: SkullIcon,
    // },
    {
      title: "ARDI",
      url: "/in/ardi",
      icon: Factory02Icon,
    },
    // {
    //   title: "KPR",
    //   url: "/in/kpr",
    //   icon: Calendar03Icon,
    // },
  ];

  const handleItemClick = () => {
    // Close the sidebar on mobile when an item is clicked
    setOpenMobile(false);
  };

  return (
    <>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {items.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton>
                    <Link href={item.url} onClick={handleItemClick}>
                      <div className="flex justify-start items-center gap-2 px-4 tracking-wider text-base capitalize">
                        <HugeiconsIcon
                          icon={item.icon}
                          strokeWidth={2}
                          size={22}
                        />
                        <span>{item.title}</span>
                      </div>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>{navigation("systems")}</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {systems.map((system) => (
                <SidebarMenuItem key={system.title}>
                  <SidebarMenuButton>
                    <Link href={system.url} onClick={handleItemClick}>
                      <div className="flex justify-start items-center gap-2 px-4 tracking-wider text-base capitalize">
                        <HugeiconsIcon
                          icon={system.icon}
                          strokeWidth={2}
                          size={22}
                        />
                        <span>{system.title}</span>
                      </div>
                    </Link>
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
            <SidebarMenuButton>
              <div
                className="flex justify-start items-center gap-2 px-4 tracking-wider text-base"
                onClick={handleLogout}
              >
                <HugeiconsIcon
                  icon={LogoutCircle01Icon}
                  strokeWidth={2}
                  size={18}
                />
                <span>{auth("signOut")}</span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </>
  );
}

"use client";

import {
  LogoutCircle01Icon,
  Home02Icon,
  Folder01Icon,
} from "@hugeicons/core-free-icons";
import { MessageSquare } from "lucide-react";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";
import { useTranslation } from "@/lib/hooks/useTranslation";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { ORGS } from "@/lib/constants/orgs";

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
  const { routes, auth, projects } = useTranslation();

  const idToken = useQuery(api.auth.getKeycloakIdToken);

  const handleLogout = async () => {
    const issuerUrl = process.env.NEXT_PUBLIC_AUTH_KEYCLOAK_ISSUER;
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
    const logOutUrl = new URL(`${issuerUrl}/protocol/openid-connect/logout`);

    if (idToken) {
      logOutUrl.searchParams.set("id_token_hint", idToken);
    }
    logOutUrl.searchParams.set("post_logout_redirect_uri", `${siteUrl}/signin`);

    await authClient.signOut();
    window.location.href = logOutUrl.toString();
  };

  const handleItemClick = () => {
    setOpenMobile(false);
  };

  return (
    <>
      <SidebarContent className="font-head">
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  render={<Link href="/in" onClick={handleItemClick} />}
                  className="cursor-default flex justify-start items-center gap-2 px-4 tracking-wider text-2xl capitalize"
                >
                  <HugeiconsIcon icon={Home02Icon} strokeWidth={2} size={22} />
                  <span>{routes("home")}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  render={<Link href="/in/chats" onClick={handleItemClick} />}
                  className="cursor-default flex justify-start items-center gap-2 px-4 tracking-wider text-2xl capitalize"
                >
                  <MessageSquare strokeWidth={2} size={22} />
                  <span>Chats</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel className="text-md text-olive-400 font-display select-none">
            {projects("title")}
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {ORGS.map((org) => (
                <SidebarMenuItem key={org}>
                  <SidebarMenuButton
                    render={
                      <Link
                        href={`/in/projects/${org}`}
                        onClick={handleItemClick}
                      />
                    }
                    className="cursor-default flex justify-start items-center gap-2 px-4 tracking-wider text-xl"
                  >
                    <HugeiconsIcon
                      icon={Folder01Icon}
                      strokeWidth={2}
                      size={20}
                    />
                    <span>{org}</span>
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
            <SidebarMenuButton
              className="flex justify-start items-center gap-2 px-4 tracking-wider text-base"
              onClick={handleLogout}
            >
              <HugeiconsIcon
                icon={LogoutCircle01Icon}
                strokeWidth={2}
                size={18}
              />
              <span>{auth("signOut")}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </>
  );
}

"use client";

import {
  LogoutCircle01Icon,
  Home02Icon,
  Factory02Icon,
  GridIcon,
  TaskEdit01Icon,
  DashboardSpeed01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";
import { useTranslation } from "@/lib/hooks/useTranslation";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";

import {
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarMenuSub,
  SidebarMenuSubItem,
  SidebarMenuSubButton,
  useSidebar,
} from "@/lib/components/shadcn/sidebar";

export function CcSidebarContent() {
  const { setOpenMobile } = useSidebar();
  const { routes, navigation, auth } = useTranslation();

  const idToken = useQuery(api.auth.getKeycloakIdToken);
  const projects = useQuery(api.projects.queries.getAll);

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
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  render={<Link href="/in" onClick={handleItemClick} />}
                  className="cursor-default flex justify-start items-center gap-2 px-4 tracking-wider text-base capitalize"
                >
                  <HugeiconsIcon icon={Home02Icon} strokeWidth={2} size={22} />
                  <span>{routes("home")}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>{navigation("projects")}</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {projects === undefined ? (
                <SidebarMenuItem>
                  <SidebarMenuButton className="px-4 text-sm text-muted-foreground">
                    <span>Loading...</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ) : (
                projects.map((project) => (
                  <SidebarMenuItem key={project._id}>
                    <SidebarMenuButton
                      render={
                        <Link
                          href={`/in/projects/${project.slug}`}
                          onClick={handleItemClick}
                        />
                      }
                      className="cursor-default flex justify-start items-center gap-2 px-4 tracking-wider text-base capitalize"
                    >
                      <HugeiconsIcon
                        icon={Factory02Icon}
                        strokeWidth={2}
                        size={22}
                      />
                      <span>{project.name}</span>
                    </SidebarMenuButton>
                    <ProjectSubMenu
                      projectSlug={project.slug}
                      projectId={project._id}
                      onItemClick={handleItemClick}
                    />
                  </SidebarMenuItem>
                ))
              )}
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

function ProjectSubMenu({
  projectSlug,
  projectId,
  onItemClick,
}: {
  projectSlug: string;
  projectId: Id<"projects">;
  onItemClick: () => void;
}) {
  const modules = useQuery(api.modules.queries.getByProject, {
    projectId,
  });

  return (
    <SidebarMenuSub>
      <SidebarMenuSubItem>
        <SidebarMenuSubButton
          render={
            <Link href={`/in/projects/${projectSlug}`} onClick={onItemClick} />
          }
        >
          <HugeiconsIcon
            icon={DashboardSpeed01Icon}
            strokeWidth={2}
            size={16}
          />
          <span>Overview</span>
        </SidebarMenuSubButton>
      </SidebarMenuSubItem>
      {modules?.map((mod) => (
        <SidebarMenuSubItem key={mod._id}>
          <SidebarMenuSubButton
            render={
              <Link
                href={`/in/projects/${projectSlug}/modules/${mod.slug}`}
                onClick={onItemClick}
              />
            }
          >
            <HugeiconsIcon icon={GridIcon} strokeWidth={2} size={16} />
            <span>{mod.name}</span>
          </SidebarMenuSubButton>
        </SidebarMenuSubItem>
      ))}
      <SidebarMenuSubItem>
        <SidebarMenuSubButton
          render={
            <Link
              href={`/in/projects/${projectSlug}/issues`}
              onClick={onItemClick}
            />
          }
        >
          <HugeiconsIcon icon={TaskEdit01Icon} strokeWidth={2} size={16} />
          <span>Issues</span>
        </SidebarMenuSubButton>
      </SidebarMenuSubItem>
    </SidebarMenuSub>
  );
}

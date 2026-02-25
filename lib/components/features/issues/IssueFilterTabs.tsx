"use client";

import { usePathname, useSearchParams, useRouter } from "next/navigation";
import { Tabs, TabsList, TabsTrigger } from "@/lib/components/shadcn/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/lib/components/shadcn/select";
import { useTranslation } from "@/lib/hooks/useTranslation";

type IssueStatus = "todo" | "in_progress" | "needs_checking" | "done";

type IssueFilter = IssueStatus | "all";

export function IssueFilterTabs() {
  const { issues: t } = useTranslation();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const TABS: { label: string; value: IssueFilter }[] = [
    { label: t("toDo"), value: "todo" },
    { label: t("inProgress"), value: "in_progress" },
    { label: t("needsChecking"), value: "needs_checking" },
    { label: t("done"), value: "done" },
    { label: t("all"), value: "all" },
  ];

  const statusFilter = searchParams.get("status") || "todo";
  const validFilters = ["all", "todo", "in_progress", "needs_checking", "done"];

  const currentStatus: IssueFilter = validFilters.includes(statusFilter)
    ? (statusFilter as IssueFilter)
    : "todo";

  const handleTabChange = (value: string) => {
    const params = new URLSearchParams(searchParams);
    params.set("status", value);
    router.replace(`${pathname}?${params.toString()}`);
  };

  const currentTab = TABS.find((tab) => tab.value === currentStatus);

  return (
    <>
      {/* Tabs for larger screens */}
      <div className="@5xl/main:block hidden">
        <Tabs value={currentStatus} onValueChange={handleTabChange}>
          <TabsList>
            {TABS.map((tab) => (
              <TabsTrigger key={tab.value} value={tab.value}>
                {tab.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>

      {/* Dropdown for smaller screens */}
      <div className="@5xl/main:hidden block">
        <Select
          value={currentStatus}
          onValueChange={(value) => {
            if (value) handleTabChange(value);
          }}
        >
          <SelectTrigger className="w-full min-w-48">
            <SelectValue>{currentTab?.label}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {TABS.map((tab) => (
              <SelectItem key={tab.value} value={tab.value}>
                {tab.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </>
  );
}

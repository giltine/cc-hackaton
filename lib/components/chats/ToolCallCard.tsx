"use client";

import { cn } from "@/lib/utils";

type ToolUse = {
  type: "tool_use";
  id: string;
  name: string;
  input: Record<string, unknown>;
};

type ToolResult = {
  type: "tool_result";
  tool_use_id: string;
  content: string;
  isError?: boolean;
};

type Props = {
  toolUse: ToolUse;
  toolResult?: ToolResult;
};

export function ToolCallCard({ toolUse, toolResult }: Props) {
  // Format input: show first 2-3 args inline, truncate rest
  const inputEntries = Object.entries(toolUse.input);
  const displayedArgs = inputEntries.slice(0, 3);
  const hasMore = inputEntries.length > 3;
  
  const argsString = displayedArgs
    .map(([key, value]) => {
      const valueStr = typeof value === "string" 
        ? value 
        : JSON.stringify(value);
      return `${key}=${valueStr}`;
    })
    .join(" ");

  // Truncate result content to ~120 chars
  const resultContent = toolResult?.content
    ? toolResult.content.length > 120
      ? toolResult.content.slice(0, 120) + "…"
      : toolResult.content
    : null;

  return (
    <div
      className={cn(
        "rounded border bg-muted/50 px-3 py-2 text-sm font-mono space-y-1",
        toolResult?.isError && "border-destructive bg-destructive/10",
      )}
    >
      <div className="flex items-start gap-2">
        <span className="shrink-0">🔧</span>
        <div className="flex-1 min-w-0">
          <span className="font-semibold">{toolUse.name}</span>
          {argsString && (
            <span className="text-muted-foreground ml-2">
              {argsString}
              {hasMore && "…"}
            </span>
          )}
        </div>
      </div>
      {resultContent && (
        <div className="flex items-start gap-2 pl-6">
          <span className="shrink-0 text-muted-foreground">↳</span>
          <span
            className={cn(
              "flex-1 break-words",
              toolResult?.isError
                ? "text-destructive"
                : "text-muted-foreground",
            )}
          >
            {resultContent}
          </span>
        </div>
      )}
    </div>
  );
}

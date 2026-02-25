"use client";

import { useMemo } from "react";
import { LexicalComposer } from "@lexical/react/LexicalComposer";
import { HeadingNode } from "@lexical/rich-text";
import { LinkNode, AutoLinkNode } from "@lexical/link";
import { LinkPlugin } from "@lexical/react/LexicalLinkPlugin";
import { RichTextPlugin } from "@lexical/react/LexicalRichTextPlugin";
import { ContentEditable } from "@lexical/react/LexicalContentEditable";
import { LexicalErrorBoundary } from "@lexical/react/LexicalErrorBoundary";
import { ClickableLinkPlugin } from "@lexical/react/LexicalClickableLinkPlugin";
import { EditorThemeClasses } from "lexical";

import type { LexicalContent } from "@/lib/validation";
import { cn } from "@/lib/utils";

const theme: EditorThemeClasses = {
  text: {
    bold: "font-semibold",
    underline: "underline",
    italic: "italic",
  },
  link: "underline cursor-pointer font-semibold decoration-primary decoration-2 underline-offset-3 hover:no-underline hover:text-primary",
  paragraph: "mb-4",
  heading: {
    h3: "text-xl font-bold mb-2",
  },
};

export function LexicalReader({
  content,
  namespace = "",
  className,
}: {
  content: LexicalContent | null;
  namespace?: string;
  className?: string;
}) {
  const initialConfig = useMemo(
    () => ({
      namespace: namespace,
      theme,
      onError: () => {},
      nodes: [HeadingNode, LinkNode, AutoLinkNode],
      editorState: content ? JSON.stringify(content) : undefined,
      editable: false, // Set the editor to be non-editable at config level
    }),
    [namespace, content],
  );

  return (
    <LexicalComposer initialConfig={initialConfig}>
      <div className="relative">
        <RichTextPlugin
          contentEditable={
            <ContentEditable
              readOnly={true}
              className={cn(
                "w-full bg-base-3 text-base cursor-text",
                className,
              )}
            />
          }
          ErrorBoundary={LexicalErrorBoundary}
        />
        <LinkPlugin />
        <ClickableLinkPlugin />
      </div>
    </LexicalComposer>
  );
}

"use client";

import { useMemo } from "react";
import { LexicalComposer } from "@lexical/react/LexicalComposer";
import { HeadingNode } from "@lexical/rich-text";
import { LinkNode, AutoLinkNode } from "@lexical/link";
import { LinkPlugin } from "@lexical/react/LexicalLinkPlugin";
import { RichTextPlugin } from "@lexical/react/LexicalRichTextPlugin";
import { OnChangePlugin } from "@lexical/react/LexicalOnChangePlugin";
import { ContentEditable } from "@lexical/react/LexicalContentEditable";
import { LexicalErrorBoundary } from "@lexical/react/LexicalErrorBoundary";
import { HistoryPlugin } from "@lexical/react/LexicalHistoryPlugin";
import { ClickableLinkPlugin } from "@lexical/react/LexicalClickableLinkPlugin";

import { EditorState } from "lexical";
import { EditorThemeClasses } from "lexical";

import { LexicalToolbarPlugin } from "@/lib/components";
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

interface LexicalProps {
  content: LexicalContent | null;
  namespace: string;
  onChange?: (value: LexicalContent) => void;
  placeholder?: string;
  className?: string;
  editable?: boolean;
}

export function LexicalEditor({
  content,
  namespace,
  onChange,
  placeholder,
  className,
  editable = true,
}: LexicalProps) {
  // Create a stable stringified version of content for comparison
  const contentString = useMemo(() => {
    if (!content) return null;
    if (
      !content.root ||
      !content.root.children ||
      content.root.children.length === 0
    ) {
      return null;
    }
    return JSON.stringify(content);
  }, [content]);

  const initialConfig = useMemo(() => {
    return {
      namespace: namespace,
      theme,
      onError: () => {},
      nodes: [HeadingNode, LinkNode, AutoLinkNode],
      editorState: contentString || undefined,
      editable,
    };
  }, [namespace, contentString, editable]);

  const handleEditorChange = (editorState: EditorState) => {
    // Convert EditorState to serialized JSON
    const serializedState = editorState.toJSON();

    // Create a properly typed LexicalContent object
    const jsonState: LexicalContent = {
      root: {
        children: serializedState.root.children,
        direction: serializedState.root.direction || "ltr",
        format: serializedState.root.format,
        indent: serializedState.root.indent,
        type: "root",
        version: serializedState.root.version,
      },
    };

    // Call the onChange callback if provided
    if (onChange) {
      onChange(jsonState);
    }
  };

  return (
    <LexicalComposer initialConfig={initialConfig}>
      <div className="space-y-2">
        {editable && <LexicalToolbarPlugin />}
        <div className="relative">
          <RichTextPlugin
            contentEditable={
              <ContentEditable
                aria-placeholder={"Enter some text..."}
                placeholder={
                  <div className="absolute top-2.5 left-[13.6px] text-sm text-muted-foreground">
                    {placeholder}
                  </div>
                }
                className={cn(
                  "w-full border-(length:--kpr-border) border-input focus:border-primary bg-base-3 px-3 py-2 text-base ring-offset-background focus-visible:outline-hidden focus-visible:ring-none focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm",
                  className,
                )}
              />
            }
            ErrorBoundary={LexicalErrorBoundary}
          />
          <HistoryPlugin />
          <OnChangePlugin onChange={handleEditorChange} />
          <LinkPlugin />
          <ClickableLinkPlugin />
        </div>
      </div>
    </LexicalComposer>
  );
}

"use client";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/lib/components/shadcn/dialog";
import { Input } from "@/lib/components/shadcn/input";
import { Label } from "@/lib/components/shadcn/label";
import { TOGGLE_LINK_COMMAND } from "@lexical/link";
import { $isLinkNode } from "@lexical/link";
import {
  LOW_PRIORITY,
  RichTextAction,
  RICH_TEXT_OPTIONS,
  sanitizeUrl,
} from "@/lib/utils";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import {
  $getSelection,
  $isRangeSelection,
  CAN_REDO_COMMAND,
  CAN_UNDO_COMMAND,
  FORMAT_ELEMENT_COMMAND,
  FORMAT_TEXT_COMMAND,
  REDO_COMMAND,
  SELECTION_CHANGE_COMMAND,
  UNDO_COMMAND,
  $createParagraphNode,
} from "lexical";
import { useEffect, useState } from "react";
import { mergeRegister } from "@lexical/utils";
import { $createHeadingNode, $isHeadingNode } from "@lexical/rich-text";
import { $setBlocksType } from "@lexical/selection";
import { useKeyBindings } from "@/lib/hooks";
import { match } from "ts-pattern";

import { Button } from "@/lib/components/shadcn/button";
import { Separator } from "@/lib/components/shadcn/separator";

export function LexicalToolbarPlugin() {
  const [editor] = useLexicalComposerContext();
  const [disableMap, setDisableMap] = useState<{ [id: string]: boolean }>({
    [RichTextAction.Undo]: true,
    [RichTextAction.Redo]: true,
  });
  const [selectionMap, setSelectionMap] = useState<{ [id: string]: boolean }>(
    {},
  );
  const [isHeading, setIsHeading] = useState(false);

  const [linkDialogOpen, setLinkDialogOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [editingLink, setEditingLink] = useState(false);

  const updateToolbar = () => {
    const selection = $getSelection();

    if ($isRangeSelection(selection)) {
      const newSelectionMap = {
        [RichTextAction.Bold]: selection.hasFormat("bold"),
        [RichTextAction.Italics]: selection.hasFormat("italic"),
        [RichTextAction.Underline]: selection.hasFormat("underline"),
      };
      setSelectionMap(newSelectionMap);

      // Check if selection is in a heading - using a different approach
      let headingFound = false;
      const anchorNode = selection.anchor.getNode();

      // Check if current node or any parent is a heading
      let checkNode = anchorNode;
      while (checkNode != null) {
        if ($isHeadingNode(checkNode)) {
          headingFound = true;
          break;
        }
        // Get parent if it exists
        const parent = checkNode.getParent();
        if (parent === null) break;
        checkNode = parent;
      }

      setIsHeading(headingFound);
    }
  };

  useEffect(() => {
    return mergeRegister(
      editor.registerUpdateListener(({ editorState }) => {
        editorState.read(() => {
          updateToolbar();
        });
      }),
      editor.registerCommand(
        SELECTION_CHANGE_COMMAND,
        () => {
          updateToolbar();
          return false;
        },
        LOW_PRIORITY,
      ),
      editor.registerCommand(
        CAN_UNDO_COMMAND,
        (payload) => {
          setDisableMap((prevDisableMap) => ({
            ...prevDisableMap,
            [RichTextAction.Undo]: !payload,
          }));
          return false;
        },
        LOW_PRIORITY,
      ),
      editor.registerCommand(
        CAN_REDO_COMMAND,
        (payload) => {
          setDisableMap((prevDisableMap) => ({
            ...prevDisableMap,
            [RichTextAction.Redo]: !payload,
          }));
          return false;
        },
        LOW_PRIORITY,
      ),
    );
  }, [editor]);

  const onAction = (id: RichTextAction) => {
    match(id)
      // Text formatting commands
      .with(RichTextAction.Bold, () =>
        editor.dispatchCommand(FORMAT_TEXT_COMMAND, "bold"),
      )
      .with(RichTextAction.Italics, () =>
        editor.dispatchCommand(FORMAT_TEXT_COMMAND, "italic"),
      )
      .with(RichTextAction.Underline, () =>
        editor.dispatchCommand(FORMAT_TEXT_COMMAND, "underline"),
      )
      // Alignment commands
      .with(RichTextAction.LeftAlign, () =>
        editor.dispatchCommand(FORMAT_ELEMENT_COMMAND, "left"),
      )
      .with(RichTextAction.RightAlign, () =>
        editor.dispatchCommand(FORMAT_ELEMENT_COMMAND, "right"),
      )
      .with(RichTextAction.CenterAlign, () =>
        editor.dispatchCommand(FORMAT_ELEMENT_COMMAND, "center"),
      )
      .with(RichTextAction.JustifyAlign, () =>
        editor.dispatchCommand(FORMAT_ELEMENT_COMMAND, "justify"),
      )

      // History commands
      .with(RichTextAction.Undo, () =>
        editor.dispatchCommand(UNDO_COMMAND, undefined),
      )
      .with(RichTextAction.Redo, () =>
        editor.dispatchCommand(REDO_COMMAND, undefined),
      )
      .with(RichTextAction.Heading, () => applyHeading())
      .with(RichTextAction.Divider, () => {
        // Just a UI element, no action needed
      })
      .with(RichTextAction.Link, () => {
        // Check if there's a valid selection and if it contains a link
        editor.getEditorState().read(() => {
          const selection = $getSelection();
          if (!$isRangeSelection(selection)) return;

          const node = selection.getNodes()[0];
          const parent = node.getParent();
          if ($isLinkNode(parent)) {
            // We're editing an existing link
            setLinkUrl(parent.getURL());
            setEditingLink(true);
          } else {
            // Creating a new link
            setLinkUrl("");
            setEditingLink(false);
          }
        });

        setLinkDialogOpen(true);
      })
      .exhaustive();
  };

  const insertLink = () => {
    const sanitizedUrl = sanitizeUrl(linkUrl);
    if (!sanitizedUrl) return;

    editor.dispatchCommand(TOGGLE_LINK_COMMAND, sanitizedUrl);
    setLinkDialogOpen(false);
  };

  const removeLink = () => {
    editor.dispatchCommand(TOGGLE_LINK_COMMAND, null);
    setLinkDialogOpen(false);
  };

  useKeyBindings({ onAction });

  const applyHeading = () => {
    editor.update(() => {
      const selection = $getSelection();
      if ($isRangeSelection(selection)) {
        // Toggle between heading and paragraph
        if (isHeading) {
          // If it's already a heading, convert back to paragraph
          $setBlocksType(selection, () => $createParagraphNode());
        } else {
          // If it's not a heading, convert to h3
          $setBlocksType(selection, () => $createHeadingNode("h3"));
        }
      }
    });
  };

  return (
    <>
      <div className="flex items-center bg-card flex-wrap gap-1 sm:w-fit px-1">
        {/* Heading Button */}
        <Button
          variant="ghost"
          className={`h-8 text-xs ${isHeading ? "bg-primary" : ""}`}
          onClick={() => onAction(RichTextAction.Heading)}
          type="button"
        >
          Antraštė
        </Button>

        {RICH_TEXT_OPTIONS.map(({ id, label, icon }, index) =>
          id === RichTextAction.Divider ? (
            <Separator
              key={`${id}-${index}`}
              orientation="vertical"
              className="mx-1 h-6"
            />
          ) : (
            <Button
              key={id}
              type="button"
              variant={selectionMap[id] ? "default" : "ghost"}
              size="icon"
              className={`h-8 w-8 rounded-none text-muted-foreground ${
                id === RichTextAction.Link ? "sm:mr-0 mr-2" : ""
              }`}
              onClick={() => onAction(id)}
              disabled={disableMap[id]}
              title={label as string}
            >
              {icon}
            </Button>
          ),
        )}
      </div>
      {/* Link Dialog */}
      <Dialog open={linkDialogOpen} onOpenChange={setLinkDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingLink ? "Redaguoti nuorodą" : "Pridėti nuorodą"}
            </DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="link-url" className="text-right">
                URL
              </Label>
              <Input
                id="link-url"
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="https://..."
                className="col-span-3"
              />
            </div>
          </div>
          <DialogFooter>
            {editingLink && (
              <Button variant="destructive" onClick={removeLink}>
                Šalinti
              </Button>
            )}
            <Button onClick={insertLink}>
              {editingLink ? "Atnaujinti" : "Pridėti"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

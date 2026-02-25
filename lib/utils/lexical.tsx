import {
  TextBoldIcon,
  TextItalicIcon,
  TextUnderlineIcon,
  Link01Icon,
  TextAlignLeftIcon,
  TextAlignCenterIcon,
  TextAlignRightIcon,
  TextAlignJustifyCenterIcon,
  UndoIcon,
  RedoIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

export enum RichTextAction {
  Bold = "bold",
  Italics = "italics",
  Underline = "underline",
  Link = "link",
  LeftAlign = "leftAlign",
  CenterAlign = "centerAlign",
  RightAlign = "rightAlign",
  JustifyAlign = "justifyAlign",
  Divider = "divider",
  Undo = "undo",
  Redo = "redo",
  Heading = "heading",
}

export const RICH_TEXT_OPTIONS = [
  { id: RichTextAction.Bold, icon: <HugeiconsIcon icon={TextBoldIcon} size={18} />, label: "Bold" },
  { id: RichTextAction.Italics, icon: <HugeiconsIcon icon={TextItalicIcon} size={18} />, label: "Italics" },
  { id: RichTextAction.Underline, icon: <HugeiconsIcon icon={TextUnderlineIcon} size={18} />, label: "Underline" },
  { id: RichTextAction.Divider },
  { id: RichTextAction.Link, icon: <HugeiconsIcon icon={Link01Icon} size={18} />, label: "Insert Link" },
  { id: RichTextAction.Divider },
  {
    id: RichTextAction.LeftAlign,
    icon: <HugeiconsIcon icon={TextAlignLeftIcon} size={18} />,
    label: "Align Left",
  },
  {
    id: RichTextAction.CenterAlign,
    icon: <HugeiconsIcon icon={TextAlignCenterIcon} size={18} />,
    label: "Align Center",
  },
  {
    id: RichTextAction.RightAlign,
    icon: <HugeiconsIcon icon={TextAlignRightIcon} size={18} />,
    label: "Align Right",
  },
  {
    id: RichTextAction.JustifyAlign,
    icon: <HugeiconsIcon icon={TextAlignJustifyCenterIcon} size={18} />,
    label: "Align Justify",
  },

  { id: RichTextAction.Divider },
  {
    id: RichTextAction.Undo,
    icon: <HugeiconsIcon icon={UndoIcon} size={18} />,
    label: "Undo",
  },
  {
    id: RichTextAction.Redo,
    icon: <HugeiconsIcon icon={RedoIcon} size={18} />,
    label: "Redo",
  },
];

export const LOW_PRIORITY = 1;

export const EMPTY_LEXICAL_CONTENT = {
  root: {
    type: "root",
    version: 1,
    children: [
      {
        type: "paragraph",
        version: 1,
        children: [],
      },
    ],
  },
};

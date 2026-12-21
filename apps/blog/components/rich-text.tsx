"use client";
import { useState } from "react";
import { RemoveFormatting } from "lucide-react";
import { Button } from "@workspace/ui/components/button";
import {
  Editor,
  EditorBlock,
  EditorBubbleMenu,
  EditorContent,
  EditorLink,
  EditorMark,
  EditorToolbar,
  EditorToolbarSeparator,
  useEditorInstance,
} from "@workspace/ui/components/editor";
import { editorMediaExtensions } from "@workspace/ui/lib/editor-media";
import { cn } from "@workspace/ui/lib/utils";
import { cleanHtml } from "@/lib/content";
import { richContentClass } from "./sections";

function ClearFormatting() {
  const editor = useEditorInstance();
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      title="Limpiar formato"
      aria-label="Limpiar formato"
      className="text-ams-navy"
      disabled={!editor}
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => editor?.chain().focus().unsetAllMarks().clearNodes().run()}
    >
      <RemoveFormatting />
    </Button>
  );
}

export function RichText({
  value,
  onChange,
}: {
  value: string;
  onChange: (html: string) => void;
}) {
  const [initialHtml] = useState(() => cleanHtml(value));
  return (
    <Editor
      defaultValue={initialHtml}
      onValueChange={(html) => onChange(html ? cleanHtml(html) : "")}
      extensions={editorMediaExtensions}
      labels={{ content: "Contenido de la entrada" }}
      className="my-1"
    >
      <EditorToolbar className="sticky top-0 z-10">
        <EditorMark mark="bold" />
        <EditorMark mark="italic" />
        <EditorBlock block="bulletList" />
        <EditorToolbarSeparator />
        <EditorLink />
        <ClearFormatting />
      </EditorToolbar>
      <EditorContent
        className={cn(
          richContentClass,
          "flex min-h-35 flex-col font-normal data-pending:animate-pulse data-pending:bg-ams-soft [&_.tiptap]:flex-1 [&_.tiptap]:p-4",
        )}
      />
      <EditorBubbleMenu>
        <EditorMark mark="bold" />
        <EditorMark mark="italic" />
        <EditorLink />
      </EditorBubbleMenu>
    </Editor>
  );
}

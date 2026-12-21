"use client";

import { useState } from "react";
import { RemoveFormatting } from "lucide-react";
import { Button } from "@workspace/ui/components/button";
import {
  Editor,
  EditorBlock,
  EditorBlockSelect,
  EditorBubbleMenu,
  EditorContent,
  EditorLink,
  EditorMark,
  EditorRedo,
  EditorToolbar,
  EditorToolbarSeparator,
  EditorUndo,
  useEditorInstance,
} from "@workspace/ui/components/editor";
import { editorMediaExtensions } from "@workspace/ui/lib/editor-media";
import { cn } from "@workspace/ui/lib/utils";
import { cleanHtml } from "@/lib/content";
import { proseClass } from "./ui";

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

function RichTextEditorField({
  name,
  initialHtml,
  label,
  minHeightClass,
}: {
  name: string;
  initialHtml: string;
  label: string;
  minHeightClass: string;
}) {
  const [html, setHtml] = useState(initialHtml);

  return (
    <Editor
      defaultValue={initialHtml}
      onValueChange={(value) => setHtml(value ? cleanHtml(value) : "")}
      extensions={editorMediaExtensions}
      labels={{ content: label }}
    >
      <input type="hidden" name={name} value={html} />
      <EditorToolbar>
        <EditorBlockSelect
          blocks={[
            "paragraph",
            "heading2",
            "heading3",
            "bulletList",
            "orderedList",
            "blockquote",
          ]}
          className="w-40"
        />
        <EditorToolbarSeparator />
        <EditorMark mark="bold" />
        <EditorMark mark="italic" />
        <EditorMark mark="underline" />
        <EditorToolbarSeparator />
        <EditorBlock block="bulletList" />
        <EditorBlock block="orderedList" />
        <EditorBlock block="blockquote" />
        <EditorToolbarSeparator />
        <EditorLink />
        <ClearFormatting />
        <EditorToolbarSeparator />
        <EditorUndo />
        <EditorRedo />
      </EditorToolbar>
      <EditorContent
        className={cn(
          proseClass,
          minHeightClass,
          "flex max-h-[60vh] flex-col font-normal sm:max-h-[36rem] data-pending:animate-pulse data-pending:bg-ams-soft [&_.tiptap]:flex-1 [&_.tiptap]:px-4 [&_.tiptap]:py-3 [&_blockquote]:border-l-3 [&_blockquote]:border-ams-navy/25 [&_blockquote]:text-ams-navy/75",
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

export function RichTextEditor({
  name,
  defaultValue = "",
  label,
  minHeightClass = "min-h-48",
}: {
  name: string;
  defaultValue?: string;
  label: string;
  minHeightClass?: string;
}) {
  const initialHtml = cleanHtml(defaultValue);
  return (
    <RichTextEditorField
      key={initialHtml}
      name={name}
      initialHtml={initialHtml}
      label={label}
      minHeightClass={minHeightClass}
    />
  );
}

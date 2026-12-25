"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  ImagePlus,
  Loader2,
  RefreshCw,
  RemoveFormatting,
  Trash2,
} from "lucide-react";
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
import { Input } from "@workspace/ui/components/input";
import {
  editorMediaExtensions,
  imageFileHandler,
} from "@workspace/ui/lib/editor-media";
import { cn } from "@workspace/ui/lib/utils";
import { cleanHtml } from "@/lib/content";
import { useImageUpload } from "@/lib/use-image-upload";
import { ImagePickerButton } from "./image-picker";
import { proseClass, smallClass } from "./ui";

type TiptapEditor = NonNullable<ReturnType<typeof useEditorInstance>>;
type Upload = (file: File) => Promise<string | null>;
type SelectedImage = {
  pos: number;
  src: string;
  alt: string | null;
  width: number | string | null;
};

const IMAGE_SIZES = [
  { label: "Pequeña", width: 240 },
  { label: "Mediana", width: 420 },
  { label: "Grande", width: 640 },
  { label: "Completa", width: null },
] as const;

const imageContentClass =
  "[&_.tiptap_img]:max-h-112 [&_.tiptap_img]:cursor-pointer [&_.tiptap_img]:object-contain [&_.tiptap_img]:outline-offset-2 [&_.tiptap_img:hover]:outline-2 [&_.tiptap_img:hover]:outline-ams-navy/30 [&_.tiptap_img.ProseMirror-selectednode]:outline-3 [&_.tiptap_img.ProseMirror-selectednode]:outline-ams-red";

async function insertImages(
  editor: TiptapEditor,
  files: File[],
  pos: number | null,
  upload: Upload,
) {
  let at = pos;
  for (const file of files) {
    const src = await upload(file);
    if (!src || editor.isDestroyed) continue;
    const target = Math.min(
      at ?? editor.state.selection.to,
      editor.state.doc.content.size,
    );
    editor
      .chain()
      .focus()
      .insertContentAt(target, { type: "image", attrs: { src, alt: "" } })
      .run();
    at = null;
  }
}

function setImageAttrs(
  editor: TiptapEditor,
  pos: number,
  attrs: Partial<Omit<SelectedImage, "pos">> & { height?: null },
) {
  if (editor.state.doc.nodeAt(pos)?.type.name !== "image") return;
  editor.chain().setNodeSelection(pos).updateAttributes("image", attrs).run();
}

function useSelectedImage(editor: TiptapEditor | null) {
  const subscribe = useCallback(
    (onChange: () => void) => {
      editor?.on("transaction", onChange);
      return () => {
        editor?.off("transaction", onChange);
      };
    },
    [editor],
  );
  const snapshot = useSyncExternalStore(
    subscribe,
    () => {
      if (!editor) return null;
      const { from } = editor.state.selection;
      const node = editor.state.doc.nodeAt(from);
      if (node?.type.name !== "image" || !editor.isActive("image")) return null;
      return JSON.stringify({
        pos: from,
        src: node.attrs.src,
        alt: node.attrs.alt,
        width: node.attrs.width,
      });
    },
    () => null,
  );
  return snapshot ? (JSON.parse(snapshot) as SelectedImage) : null;
}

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

function InsertImage({
  upload,
  uploading,
}: {
  upload: Upload;
  uploading: boolean;
}) {
  const editor = useEditorInstance();
  return (
    <ImagePickerButton
      variant="ghost"
      size="icon-sm"
      title="Insertar imagen"
      aria-label="Insertar imagen"
      className="text-ams-navy"
      disabled={!editor || uploading}
      onPick={(file) => editor && insertImages(editor, [file], null, upload)}
    >
      {uploading ? <Loader2 className="animate-spin" /> : <ImagePlus />}
    </ImagePickerButton>
  );
}

function SelectedImagePanel({
  upload,
  uploading,
}: {
  upload: Upload;
  uploading: boolean;
}) {
  const editor = useEditorInstance();
  const image = useSelectedImage(editor);
  if (!editor || !image) return null;
  const currentWidth = image.width === null ? null : Number(image.width);
  return (
    <div
      role="group"
      aria-label="Imagen seleccionada"
      className="flex flex-wrap items-center gap-2 border-b border-input bg-ams-soft px-3 py-2"
    >
      <span className="text-xs font-bold text-ams-navy">
        Imagen seleccionada
      </span>
      <div
        role="group"
        aria-label="Tamaño"
        className="flex overflow-hidden rounded-md border border-input bg-white"
      >
        {IMAGE_SIZES.map((size) => (
          <Button
            key={size.label}
            type="button"
            variant="ghost"
            size="sm"
            aria-pressed={currentWidth === size.width}
            className="rounded-none text-xs font-normal text-ams-navy aria-pressed:bg-ams-navy aria-pressed:text-white"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() =>
              setImageAttrs(editor, image.pos, {
                width: size.width,
                height: null,
              })
            }
          >
            {size.label}
          </Button>
        ))}
      </div>
      <Input
        aria-label="Descripción de la imagen"
        placeholder="Descripción (texto alternativo)"
        maxLength={500}
        value={image.alt ?? ""}
        className="h-8 min-w-48 flex-1 bg-white text-sm"
        onChange={(event) =>
          setImageAttrs(editor, image.pos, { alt: event.target.value })
        }
      />
      <ImagePickerButton
        variant="outline"
        size="sm"
        disabled={uploading}
        onPick={async (file) => {
          const src = await upload(file);
          if (src) setImageAttrs(editor, image.pos, { src });
        }}
      >
        {uploading ? <Loader2 className="animate-spin" /> : <RefreshCw />}
        Reemplazar
      </ImagePickerButton>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="text-ams-red"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() =>
          editor
            .chain()
            .focus()
            .setNodeSelection(image.pos)
            .deleteSelection()
            .run()
        }
      >
        <Trash2 />
        Quitar
      </Button>
    </div>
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
  const { upload, uploading } = useImageUpload();
  const uploadRef = useRef(upload);
  useEffect(() => {
    uploadRef.current = upload;
  });
  const [extensions] = useState(() => [
    ...editorMediaExtensions,
    imageFileHandler((editor, files, pos) =>
      insertImages(editor, files, pos, (file) => uploadRef.current(file)),
    ),
  ]);

  return (
    <>
      <Editor
        defaultValue={initialHtml}
        onValueChange={(value) => setHtml(value ? cleanHtml(value) : "")}
        extensions={extensions}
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
          <InsertImage upload={upload} uploading={uploading} />
          <ClearFormatting />
          <EditorToolbarSeparator />
          <EditorUndo />
          <EditorRedo />
        </EditorToolbar>
        <SelectedImagePanel upload={upload} uploading={uploading} />
        <EditorContent
          className={cn(
            proseClass,
            imageContentClass,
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
      <p className={cn(smallClass, "mt-1.5")} aria-live="polite">
        {uploading
          ? "Subiendo imagen…"
          : "Haz clic en una imagen para cambiar su tamaño, descripción o reemplazarla. También puedes arrastrar o pegar imágenes."}
      </p>
    </>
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

"use client";

import { useEffect, useRef, useState } from "react";
import {
  Bold,
  Heading2,
  Heading3,
  Italic,
  Link2,
  List,
  ListOrdered,
  Quote,
  Redo2,
  RemoveFormatting,
  Underline,
  Undo2,
  Unlink,
} from "lucide-react";
import { Input } from "@workspace/ui/components/input";
import { cn } from "@workspace/ui/lib/utils";
import { cleanHtml, safeUrl } from "@/lib/content";
import { proseClass } from "./ui";

const toolButtonClass =
  "inline-flex h-8 items-center justify-center gap-1 rounded-md border border-ams-navy/15 bg-white px-2 text-xs font-medium text-ams-navy transition-colors hover:bg-ams-soft disabled:opacity-50";

function normalizeEditorHtml(element: HTMLDivElement): string {
  const hasMedia = element.querySelector("img, iframe, video") !== null;
  if (!hasMedia && element.textContent?.trim() === "") {
    return "";
  }
  return cleanHtml(element.innerHTML);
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
  const editorRef = useRef<HTMLDivElement>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const [html, setHtml] = useState(initialHtml);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");

  useEffect(() => {
    if (editorRef.current) {
      editorRef.current.innerHTML = initialHtml;
    }
    setHtml(initialHtml);
  }, [initialHtml]);

  function syncFromDom() {
    if (!editorRef.current) return;
    setHtml(normalizeEditorHtml(editorRef.current));
  }

  function saveSelection() {
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0 || !editorRef.current) return;
    const range = selection.getRangeAt(0);
    if (editorRef.current.contains(range.commonAncestorContainer)) {
      savedRangeRef.current = range.cloneRange();
    }
  }

  function restoreSelection() {
    const range = savedRangeRef.current;
    if (!range) return;
    const selection = window.getSelection();
    if (!selection) return;
    selection.removeAllRanges();
    selection.addRange(range);
  }

  function runCommand(command: string, value?: string) {
    editorRef.current?.focus();
    document.execCommand(command, false, value);
    syncFromDom();
  }

  function applyLink() {
    const valid = safeUrl(linkUrl);
    if (!valid) return;
    editorRef.current?.focus();
    restoreSelection();
    document.execCommand("createLink", false, valid);
    syncFromDom();
    setLinkUrl("");
    setLinkOpen(false);
    savedRangeRef.current = null;
  }

  return (
    <div className="rounded-xl border border-ams-navy/20 bg-white focus-within:border-ams-navy/50 focus-within:ring-2 focus-within:ring-ams-navy/10">
      <input type="hidden" name={name} value={html} />

      <div
        className="flex flex-wrap items-center gap-1 border-b border-ams-navy/10 bg-ams-soft/50 p-2"
        onMouseDown={(e) => e.preventDefault()}
      >
        <button
          type="button"
          title="Párrafo"
          aria-label="Párrafo"
          className={toolButtonClass}
          onClick={() => runCommand("formatBlock", "p")}
        >
          P
        </button>
        <button
          type="button"
          title="Título"
          aria-label="Título"
          className={toolButtonClass}
          onClick={() => runCommand("formatBlock", "h2")}
        >
          <Heading2 className="size-3.5" />
        </button>
        <button
          type="button"
          title="Subtítulo"
          aria-label="Subtítulo"
          className={toolButtonClass}
          onClick={() => runCommand("formatBlock", "h3")}
        >
          <Heading3 className="size-3.5" />
        </button>

        <span className="mx-1 h-5 w-px bg-ams-navy/15" aria-hidden />

        <button
          type="button"
          title="Negrita"
          aria-label="Negrita"
          className={toolButtonClass}
          onClick={() => runCommand("bold")}
        >
          <Bold className="size-3.5" />
        </button>
        <button
          type="button"
          title="Cursiva"
          aria-label="Cursiva"
          className={toolButtonClass}
          onClick={() => runCommand("italic")}
        >
          <Italic className="size-3.5" />
        </button>
        <button
          type="button"
          title="Subrayado"
          aria-label="Subrayado"
          className={toolButtonClass}
          onClick={() => runCommand("underline")}
        >
          <Underline className="size-3.5" />
        </button>

        <span className="mx-1 h-5 w-px bg-ams-navy/15" aria-hidden />

        <button
          type="button"
          title="Lista con viñetas"
          aria-label="Lista con viñetas"
          className={toolButtonClass}
          onClick={() => runCommand("insertUnorderedList")}
        >
          <List className="size-3.5" />
        </button>
        <button
          type="button"
          title="Lista numerada"
          aria-label="Lista numerada"
          className={toolButtonClass}
          onClick={() => runCommand("insertOrderedList")}
        >
          <ListOrdered className="size-3.5" />
        </button>
        <button
          type="button"
          title="Cita"
          aria-label="Cita"
          className={toolButtonClass}
          onClick={() => runCommand("formatBlock", "blockquote")}
        >
          <Quote className="size-3.5" />
        </button>

        <span className="mx-1 h-5 w-px bg-ams-navy/15" aria-hidden />

        <button
          type="button"
          title="Añadir enlace"
          aria-label="Añadir enlace"
          className={cn(toolButtonClass, linkOpen && "bg-ams-soft")}
          onClick={() => {
            saveSelection();
            setLinkOpen((open) => !open);
          }}
        >
          <Link2 className="size-3.5" />
        </button>
        <button
          type="button"
          title="Quitar enlace"
          aria-label="Quitar enlace"
          className={toolButtonClass}
          onClick={() => runCommand("unlink")}
        >
          <Unlink className="size-3.5" />
        </button>
        <button
          type="button"
          title="Limpiar formato"
          aria-label="Limpiar formato"
          className={toolButtonClass}
          onClick={() => runCommand("removeFormat")}
        >
          <RemoveFormatting className="size-3.5" />
        </button>

        <span className="mx-1 h-5 w-px bg-ams-navy/15" aria-hidden />

        <button
          type="button"
          title="Deshacer"
          aria-label="Deshacer"
          className={toolButtonClass}
          onClick={() => runCommand("undo")}
        >
          <Undo2 className="size-3.5" />
        </button>
        <button
          type="button"
          title="Rehacer"
          aria-label="Rehacer"
          className={toolButtonClass}
          onClick={() => runCommand("redo")}
        >
          <Redo2 className="size-3.5" />
        </button>
      </div>

      {linkOpen && (
        <div className="flex flex-wrap items-center gap-2 border-b border-ams-navy/10 bg-ams-soft/30 p-2">
          <Input
            type="url"
            aria-label="URL del enlace"
            placeholder="https://…"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                applyLink();
              } else if (e.key === "Escape") {
                setLinkOpen(false);
              }
            }}
            className="h-8 flex-1 bg-white text-sm"
          />
          <button
            type="button"
            className={toolButtonClass}
            disabled={!safeUrl(linkUrl)}
            onClick={applyLink}
          >
            Aplicar enlace
          </button>
          <button
            type="button"
            className={toolButtonClass}
            onClick={() => setLinkOpen(false)}
          >
            Cancelar
          </button>
        </div>
      )}

      <div
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-label={label}
        aria-multiline="true"
        className={cn(
          proseClass,
          minHeightClass,
          "max-h-[60vh] overflow-y-auto px-4 sm:max-h-[36rem] py-3 text-sm font-normal outline-none [&_blockquote]:my-3 [&_blockquote]:border-l-3 [&_blockquote]:border-ams-navy/25 [&_blockquote]:pl-4 [&_blockquote]:text-ams-navy/75",
        )}
        onInput={syncFromDom}
        onBlur={syncFromDom}
        onPaste={(e) => {
          e.preventDefault();
          const pastedHtml = e.clipboardData.getData("text/html");
          if (pastedHtml) {
            document.execCommand("insertHTML", false, cleanHtml(pastedHtml));
          } else {
            document.execCommand(
              "insertText",
              false,
              e.clipboardData.getData("text/plain"),
            );
          }
          syncFromDom();
        }}
      />
    </div>
  );
}

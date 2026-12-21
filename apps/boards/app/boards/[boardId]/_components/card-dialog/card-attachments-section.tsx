"use client";

import { Ellipsis, Link2, Paperclip, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";
import { toast } from "sonner";

import { AmsFileUpload } from "@workspace/ui/components/ams-file-upload";
import { Button } from "@workspace/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";

import { isImageAttachment } from "@/lib/attachment-media";
import { useUploadThing } from "@/lib/uploadthing-client";

import { formatUploadTime } from "../../_lib/card-format";
import type { BoardCard } from "../../_lib/types";

type Attachment = BoardCard["attachments"][number];

function AttachmentEditForm({
  attachment,
  pending,
  onCancel,
  onSave,
}: {
  attachment: Attachment;
  pending: boolean;
  onCancel: () => void;
  onSave: (name: string, url: string) => void;
}) {
  const [name, setName] = React.useState(attachment.name);
  const [url, setUrl] = React.useState(attachment.url);

  return (
    <form
      className="flex flex-col gap-2 rounded-md border bg-muted/30 p-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!url.trim()) return;
        onSave(name, url);
      }}
    >
      <Input
        placeholder="Nombre"
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <Input
        placeholder="https://..."
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        required
      />
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          Guardar
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}

function AttachmentRow({
  attachment,
  pending,
  readOnly,
  editing,
  isCover,
  onEdit,
  onCancelEdit,
  onSave,
  onRemove,
  onSetCover,
  onClearCover,
}: {
  attachment: Attachment;
  pending: boolean;
  readOnly: boolean;
  editing: boolean;
  isCover: boolean;
  onEdit: () => void;
  onCancelEdit: () => void;
  onSave: (name: string, url: string) => void;
  onRemove: () => void;
  onSetCover: () => void;
  onClearCover: () => void;
}) {
  if (editing) {
    return (
      <AttachmentEditForm
        attachment={attachment}
        pending={pending}
        onCancel={onCancelEdit}
        onSave={onSave}
      />
    );
  }

  const isImage = isImageAttachment(attachment);

  return (
    <div className="flex items-center gap-3 rounded-md border px-3 py-2 text-sm">
      {isImage ? (
        <a
          href={attachment.url}
          target="_blank"
          rel="noreferrer"
          className="shrink-0 overflow-hidden rounded border bg-muted"
          aria-label={`Abrir ${attachment.name}`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- attachment thumbnails from arbitrary URLs */}
          <img
            src={attachment.url}
            alt=""
            loading="lazy"
            className="h-16 w-24 object-cover"
          />
        </a>
      ) : (
        <span className="flex h-16 w-24 shrink-0 items-center justify-center rounded border bg-muted/40">
          <Link2 className="size-5 text-emerald-500" />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <a
          href={attachment.url}
          target="_blank"
          rel="noreferrer"
          className="block truncate font-medium underline-offset-2 hover:underline"
        >
          {attachment.name}
        </a>
        <p className="text-xs text-muted-foreground">
          Subido el {formatUploadTime(attachment.createdAt)}
          {isCover ? " · Portada" : ""}
        </p>
      </div>
      {!readOnly && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="size-7 shrink-0"
              aria-label={`Opciones de ${attachment.name}`}
            >
              <Ellipsis className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={onEdit}>Editar</DropdownMenuItem>
            {isImage &&
              (isCover ? (
                <DropdownMenuItem onClick={onClearCover}>
                  Quitar portada
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem onClick={onSetCover}>
                  Usar como portada
                </DropdownMenuItem>
              ))}
            <DropdownMenuItem variant="destructive" onClick={onRemove}>
              Eliminar
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}

export function CardAttachmentsSection({
  boardId,
  card,
  showAttachmentForm,
  attachmentName,
  attachmentUrl,
  pending,
  readOnly = false,
  attachmentUrlRef,
  onNameChange,
  onUrlChange,
  onHideForm,
  onShowForm,
  onRemove,
  onAdd,
  onUpdate,
  onSetCover,
  onClearCover,
}: {
  boardId: number;
  card: BoardCard;
  showAttachmentForm: boolean;
  attachmentName: string;
  attachmentUrl: string;
  pending: boolean;
  readOnly?: boolean;
  attachmentUrlRef: React.RefObject<HTMLInputElement | null>;
  onNameChange: (value: string) => void;
  onUrlChange: (value: string) => void;
  onHideForm: () => void;
  onShowForm: () => void;
  onRemove: (attachmentId: number) => void;
  onAdd: () => void;
  onUpdate: (attachmentId: number, name: string, url: string) => void;
  onSetCover: (url: string) => void;
  onClearCover: () => void;
}) {
  const router = useRouter();
  const [editingAttachmentId, setEditingAttachmentId] = React.useState<
    number | null
  >(null);

  const [showUpload, setShowUpload] = React.useState(false);
  const [uploadFiles, setUploadFiles] = React.useState<File[]>([]);
  const uploadProgress = React.useRef<((progress: number) => void) | null>(
    null,
  );

  React.useEffect(() => {
    setEditingAttachmentId(null);
    setShowUpload(false);
    setUploadFiles([]);
  }, [card.id]);

  const { startUpload, isUploading } = useUploadThing("cardAttachment", {
    onUploadProgress: (progress) => uploadProgress.current?.(progress),
    onClientUploadComplete: () => {
      toast.success("Archivo(s) subido(s)");
      router.refresh();
    },
    onUploadError: (error) => {
      if (error.message.includes("InvalidFileType")) {
        toast.error(
          "Tipo de archivo no permitido. Sube imágenes, PDF, Excel, CSV o Word.",
        );
      } else if (error.message.includes("FileSizeMismatch")) {
        toast.error("El archivo supera el límite de 8 MB.");
      } else {
        toast.error(error.message || "Error al subir el archivo");
      }
    },
  });

  const hasAttachments = card.attachments.length > 0;
  const busy = pending || isUploading;
  const coverUrl = card.coverUrl?.trim() || null;

  if (!hasAttachments && !showAttachmentForm && readOnly) return null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label className="inline-flex shrink-0 items-center gap-2">
          <Paperclip className="size-4" />
          Adjuntos
        </Label>
        {!readOnly && !showAttachmentForm && (
          <div className="flex min-w-0 flex-wrap items-center justify-end gap-1">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 shrink px-2 text-xs"
              disabled={busy}
              aria-expanded={showUpload}
              onClick={() => setShowUpload((open) => !open)}
            >
              <Upload className="mr-1 size-3.5" />
              {isUploading ? "Subiendo…" : "Subir archivo"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 shrink px-2 text-xs"
              disabled={busy}
              onClick={onShowForm}
            >
              Añadir enlace
            </Button>
          </div>
        )}
      </div>

      {showUpload && !readOnly && (
        <AmsFileUpload
          value={uploadFiles}
          onValueChange={setUploadFiles}
          accept="image/*,application/pdf,.csv,.xls,.xlsx,.doc,.docx"
          maxFiles={4}
          maxSize={8 * 1024 * 1024}
          disabled={busy}
          dropLabel="Arrastra hasta 4 archivos aquí"
          triggerLabel="Elegir archivos"
          hint="Imágenes, PDF, Excel, CSV o Word, hasta 8 MB cada uno"
          onFileReject={(_, message) => toast.error(message)}
          onUpload={async (files, { onProgress, onSuccess, onError }) => {
            uploadProgress.current = (progress) => {
              for (const file of files) onProgress(file, progress);
            };
            try {
              const uploaded = await startUpload(files, {
                boardId,
                cardId: card.id,
              });
              if (!uploaded) throw new Error("No se pudo subir el archivo");
              for (const file of files) onSuccess(file);
              setUploadFiles([]);
              setShowUpload(false);
            } catch (error) {
              const failure =
                error instanceof Error
                  ? error
                  : new Error("No se pudo subir el archivo");
              for (const file of files) onError(file, failure);
            } finally {
              uploadProgress.current = null;
            }
          }}
        />
      )}

      {hasAttachments && (
        <ul className="space-y-2">
          {card.attachments.map((attachment) => (
            <li key={attachment.id}>
              <AttachmentRow
                attachment={attachment}
                pending={busy}
                readOnly={readOnly}
                editing={editingAttachmentId === attachment.id}
                isCover={coverUrl === attachment.url}
                onEdit={() => setEditingAttachmentId(attachment.id)}
                onCancelEdit={() => setEditingAttachmentId(null)}
                onSave={(name, url) => {
                  onUpdate(attachment.id, name, url);
                  setEditingAttachmentId(null);
                }}
                onRemove={() => onRemove(attachment.id)}
                onSetCover={() => onSetCover(attachment.url)}
                onClearCover={onClearCover}
              />
            </li>
          ))}
        </ul>
      )}

      {showAttachmentForm && !readOnly && (
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!attachmentUrl.trim()) return;
            onAdd();
          }}
        >
          <Input
            placeholder="Nombre"
            value={attachmentName}
            onChange={(e) => onNameChange(e.target.value)}
          />
          <Input
            ref={attachmentUrlRef}
            placeholder="https://..."
            value={attachmentUrl}
            onChange={(e) => onUrlChange(e.target.value)}
            required
          />
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={busy}>
              Añadir enlace
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={onHideForm}
              disabled={busy}
            >
              Cancelar
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

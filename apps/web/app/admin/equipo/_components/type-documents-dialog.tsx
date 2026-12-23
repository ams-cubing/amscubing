"use client";

import { useRef, useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ActionForm } from "@workspace/ui/components/action-form";
import { Button } from "@workspace/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@workspace/ui/components/dialog";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import type { EquipmentTypeDocumentLink } from "@workspace/db/equipment";

import { useUploadThing } from "@/lib/uploadthing-client";

import {
  addTypeDocumentLinkAction,
  addUploadedTypeDocumentAction,
  removeTypeDocumentAction,
  renameTypeAction,
} from "../_actions/inventory";
import { SubmitButton } from "./submit-button";

function UploadDocumentForm({ typeId }: { typeId: number }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [saving, startSaving] = useTransition();
  const { startUpload, isUploading } = useUploadThing("equipmentDocument", {
    onUploadError(error) {
      toast.error(error.message || "No se pudo subir el archivo.");
    },
  });
  const busy = isUploading || saving;

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const file = data.get("file");
    if (!(file instanceof File) || file.size === 0) {
      toast.error("Elige un PDF");
      return;
    }
    startSaving(async () => {
      const uploaded = await startUpload([file]);
      const key = uploaded?.[0]?.serverData?.key;
      if (!key) return;
      const payload = new FormData();
      payload.set("typeId", String(typeId));
      payload.set("name", String(data.get("name") ?? ""));
      payload.set("uploadKey", key);
      const result = await addUploadedTypeDocumentAction(null, payload);
      if (result.ok) {
        toast.success(result.message);
        formRef.current?.reset();
      } else {
        toast.error(result.message);
      }
    });
  }

  return (
    <form ref={formRef} onSubmit={submit} className="space-y-2">
      <div className="space-y-1">
        <Label htmlFor={`doc-upload-name-${typeId}`} className="text-xs">
          Nombre
        </Label>
        <Input
          id={`doc-upload-name-${typeId}`}
          name="name"
          required
          maxLength={160}
          placeholder="Manual de jueces 2027 (PDF)"
        />
      </div>
      <div className="flex items-end gap-2">
        <Input
          name="file"
          type="file"
          accept="application/pdf"
          required
          className="flex-1"
        />
        <Button type="submit" disabled={busy}>
          {isUploading ? "Subiendo…" : saving ? "Guardando…" : "Subir PDF"}
        </Button>
      </div>
    </form>
  );
}

export function TypeDocumentsDialog({
  typeId,
  typeName,
  documents,
}: {
  typeId: number;
  typeName: string;
  documents: readonly EquipmentTypeDocumentLink[];
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm">
          Editar
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{typeName}</DialogTitle>
          <DialogDescription>
            Nombre del tipo y documentos de referencia (PDF para imprimir,
            versión editable).
          </DialogDescription>
        </DialogHeader>

        <ActionForm action={renameTypeAction} className="flex items-end gap-2">
          <input type="hidden" name="typeId" value={typeId} />
          <div className="flex-1 space-y-1">
            <Label htmlFor={`type-rename-${typeId}`} className="text-xs">
              Nombre
            </Label>
            <Input
              id={`type-rename-${typeId}`}
              name="name"
              required
              maxLength={120}
              defaultValue={typeName}
            />
          </div>
          <SubmitButton variant="outline">Renombrar</SubmitButton>
        </ActionForm>

        <section className="space-y-2">
          <h3 className="text-sm font-semibold">Documentos</h3>
          {documents.length === 0 ? (
            <p className="text-muted-foreground text-sm">Sin documentos.</p>
          ) : (
            <ul className="divide-y rounded-md border">
              {documents.map((document) => (
                <li
                  key={document.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 text-sm"
                >
                  <a
                    href={document.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-primary min-w-0 truncate underline-offset-2 hover:underline"
                  >
                    {document.name}
                  </a>
                  <ActionForm action={removeTypeDocumentAction}>
                    <input
                      type="hidden"
                      name="documentId"
                      value={document.id}
                    />
                    <SubmitButton
                      variant="ghost"
                      size="icon"
                      pendingLabel="…"
                      aria-label={`Quitar ${document.name}`}
                    >
                      <Trash2 className="size-4" />
                    </SubmitButton>
                  </ActionForm>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="space-y-2">
          <h3 className="text-sm font-semibold">Subir PDF</h3>
          <UploadDocumentForm typeId={typeId} />
        </section>

        <section className="space-y-2">
          <h3 className="text-sm font-semibold">Agregar enlace</h3>
          <ActionForm action={addTypeDocumentLinkAction} className="space-y-2">
            <input type="hidden" name="typeId" value={typeId} />
            <div className="grid gap-2 sm:grid-cols-2">
              <Input
                name="name"
                required
                maxLength={160}
                placeholder="Manual de jueces 2027 (editable)"
                aria-label="Nombre del enlace"
              />
              <Input
                name="url"
                type="url"
                required
                placeholder="https://docs.google.com/…"
                aria-label="Enlace"
              />
            </div>
            <div className="flex justify-end">
              <SubmitButton variant="outline">Agregar enlace</SubmitButton>
            </div>
          </ActionForm>
        </section>
      </DialogContent>
    </Dialog>
  );
}

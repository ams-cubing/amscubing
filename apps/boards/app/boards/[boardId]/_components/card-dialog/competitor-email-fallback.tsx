"use client";

import * as React from "react";
import { toast } from "sonner";

import { Button } from "@workspace/ui/components/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog";

function downloadTextFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function CompetitorEmailFallback({
  boardId,
  alreadySent,
  disabled,
  filenameBase,
  /** When true, CSV lists only competitors with WCIF results (Correo Final). */
  competedOnly,
  onFetchHtml,
  onMarkManual,
}: {
  boardId: number;
  alreadySent: boolean;
  disabled?: boolean;
  filenameBase: string;
  competedOnly?: boolean;
  onFetchHtml: () => Promise<{ ok: true; html: string } | { ok: false; message: string }>;
  onMarkManual: (confirmResend: boolean) => Promise<
    | { ok: true; message: string; recipientCount: number }
    | { ok: false; message: string }
  >;
}) {
  const [pending, startTransition] = React.useTransition();
  const [confirmOpen, setConfirmOpen] = React.useState(false);

  const downloadCsv = () => {
    const query = competedOnly ? "?competed=1" : "";
    window.location.href = `/boards/${boardId}/correos/destinatarios${query}`;
  };

  const downloadHtml = () => {
    startTransition(async () => {
      const result = await onFetchHtml();
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      downloadTextFile(
        `${filenameBase}.html`,
        result.html,
        "text/html;charset=utf-8",
      );
      toast.success("HTML descargado");
    });
  };

  const copyHtml = () => {
    startTransition(async () => {
      const result = await onFetchHtml();
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      try {
        await navigator.clipboard.writeText(result.html);
        toast.success("HTML copiado al portapapeles");
      } catch {
        toast.error("No se pudo copiar al portapapeles");
      }
    });
  };

  const markManual = (confirmResend: boolean) => {
    startTransition(async () => {
      const result = await onMarkManual(confirmResend);
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      setConfirmOpen(false);
      toast.success(result.message);
    });
  };

  return (
    <div className="space-y-2 rounded-md border border-dashed bg-muted/20 p-3">
      <p className="text-muted-foreground text-xs leading-5">
        Si Resend no está disponible: descarga la lista de destinatarios y el
        HTML, envía el correo por tu cuenta y márcalo como enviado manualmente.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled || pending}
          onClick={downloadCsv}
        >
          Destinatarios CSV
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled || pending}
          onClick={downloadHtml}
        >
          Descargar HTML
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled || pending}
          onClick={copyHtml}
        >
          Copiar HTML
        </Button>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={disabled || pending}
          onClick={() => setConfirmOpen(true)}
        >
          Marcar enviado manualmente
        </Button>
      </div>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {alreadySent
                ? "Actualizar envío manual"
                : "Marcar como enviado manualmente"}
            </DialogTitle>
            <DialogDescription>
              {alreadySent
                ? "Este correo ya tiene un registro de envío. ¿Actualizar la fecha y el conteo sin usar Resend?"
                : "Confirma que ya enviaste el correo por otro medio. No se usará Resend."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="ghost" disabled={pending}>
                Cancelar
              </Button>
            </DialogClose>
            <Button
              disabled={pending}
              onClick={() => markManual(alreadySent)}
            >
              {pending ? "Guardando…" : "Confirmar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

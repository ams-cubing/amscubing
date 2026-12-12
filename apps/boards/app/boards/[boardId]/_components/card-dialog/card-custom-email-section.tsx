"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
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
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { Textarea } from "@workspace/ui/components/textarea";

import {
  loadCustomEmailCard,
  markCustomEmailSentManually,
  previewCustomEmailHtml,
  previewCustomEmailRecipients,
  saveCustomEmailDraft,
  sendCustomEmail,
  type CustomEmailDraftData,
} from "../../_actions/custom-email-actions";
import { isCustomEmailCard } from "../../_lib/custom-email-card";
import type { BoardDetail } from "../../_lib/types";
import { CompetitorEmailFallback } from "./competitor-email-fallback";
import { MarkdownContent } from "./markdown-content";

export { isCustomEmailCard };

type SaveStatus = "idle" | "saving" | "saved" | "error";

export function CardCustomEmailSection({
  board,
  cardId,
  readOnly,
}: {
  board: BoardDetail;
  cardId: number;
  readOnly?: boolean;
}) {
  const router = useRouter();
  const competition = board.competition;
  const [data, setData] = React.useState<CustomEmailDraftData | null>(null);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [subject, setSubject] = React.useState("");
  const [body, setBody] = React.useState("");
  const [saveStatus, setSaveStatus] = React.useState<SaveStatus>("idle");
  const [showPreview, setShowPreview] = React.useState(true);
  const [recipientCount, setRecipientCount] = React.useState<number | null>(
    null,
  );
  const [sampleNames, setSampleNames] = React.useState<string[]>([]);
  const [previewPending, startPreview] = React.useTransition();
  const [sendPending, startSend] = React.useTransition();
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const skipAutosaveRef = React.useRef(true);
  const saveGenerationRef = React.useRef(0);

  React.useEffect(() => {
    let cancelled = false;
    setLoadError(null);
    void loadCustomEmailCard({ boardId: board.id, cardId }).then((result) => {
      if (cancelled) return;
      if (!result.ok) {
        setLoadError(result.message);
        setData(null);
        return;
      }
      skipAutosaveRef.current = true;
      setData(result.data);
      setSubject(result.data.subject);
      setBody(result.data.body);
      setRecipientCount(null);
      setSampleNames([]);
      setSaveStatus("idle");
    });
    return () => {
      cancelled = true;
    };
  }, [board.id, cardId, competition?.id]);

  const persistDraft = React.useCallback(
    async (next: { subject: string; body: string }) => {
      if (!data?.canSend || readOnly) return;
      const generation = ++saveGenerationRef.current;
      setSaveStatus("saving");
      const result = await saveCustomEmailDraft({
        boardId: board.id,
        cardId,
        ...next,
      });
      if (generation !== saveGenerationRef.current) return;
      if (result.ok) {
        setSaveStatus("saved");
      } else {
        setSaveStatus("error");
        toast.error(result.message);
      }
    },
    [board.id, cardId, data?.canSend, readOnly],
  );

  React.useEffect(() => {
    if (skipAutosaveRef.current) {
      skipAutosaveRef.current = false;
      return;
    }
    if (!data?.canSend || readOnly) return;
    const handle = window.setTimeout(() => {
      void persistDraft({ subject, body });
    }, 800);
    return () => window.clearTimeout(handle);
  }, [subject, body, data?.canSend, readOnly, persistDraft]);

  if (!competition) {
    return (
      <section className="space-y-2 rounded-lg border border-dashed p-4">
        <h3 className="text-sm font-semibold">Correo personalizado</h3>
        <p className="text-muted-foreground text-sm">
          Este tablero no está ligado a una competencia.
        </p>
      </section>
    );
  }

  if (loadError) {
    return (
      <section className="space-y-2 rounded-lg border border-dashed p-4">
        <h3 className="text-sm font-semibold">Correo personalizado</h3>
        <p className="text-sm text-rose-700">{loadError}</p>
      </section>
    );
  }

  if (!data) {
    return (
      <section className="space-y-2 rounded-lg border p-4">
        <h3 className="text-sm font-semibold">Correo personalizado</h3>
        <p className="text-muted-foreground text-sm">Cargando borrador…</p>
      </section>
    );
  }

  const editable = data.canSend && !readOnly;
  const alreadySent = Boolean(data.sentAt);

  const runPreview = () => {
    startPreview(async () => {
      const result = await previewCustomEmailRecipients({
        boardId: board.id,
        cardId,
      });
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      setRecipientCount(result.count);
      setSampleNames(result.sampleNames);
      toast.success(result.message);
    });
  };

  const applySent = (recipientCountNext: number) => {
    setRecipientCount(recipientCountNext);
    setData((prev) =>
      prev
        ? {
            ...prev,
            sentAt: new Date().toISOString(),
            sentRecipientCount: recipientCountNext,
          }
        : prev,
    );
    router.refresh();
  };

  const runSend = (confirmResend: boolean) => {
    startSend(async () => {
      const result = await sendCustomEmail({
        boardId: board.id,
        cardId,
        subject,
        body,
        confirmResend,
      });
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      setConfirmOpen(false);
      applySent(result.recipientCount);
      toast.success(result.message);
    });
  };

  return (
    <section className="space-y-4 rounded-lg border p-4">
      <div>
        <h3 className="text-sm font-semibold">Correo personalizado</h3>
        <p className="text-muted-foreground mt-1 text-xs leading-5">
          Aviso ad hoc a competidores aceptados en la WCA (un correo por
          persona). El cuerpo admite Markdown. Esta tarjeta no se mueve sola al
          enviar.
        </p>
      </div>

      {!data.canSend ? (
        <p className="text-muted-foreground text-sm">
          Solo delegados u organizadores de la competencia pueden editar y
          enviar este correo.
        </p>
      ) : null}

      {alreadySent ? (
        <p className="text-sm text-emerald-800">
          Enviado
          {data.sentRecipientCount != null
            ? ` a ${data.sentRecipientCount} competidores`
            : ""}
          {data.sentAt
            ? ` el ${new Date(data.sentAt).toLocaleString("es-MX", {
                dateStyle: "medium",
                timeStyle: "short",
                timeZone: "America/Mexico_City",
              })}`
            : ""}
          .
        </p>
      ) : null}

      <div className="space-y-2">
        <Label htmlFor={`custom-email-subject-${cardId}`}>Asunto</Label>
        <Input
          id={`custom-email-subject-${cardId}`}
          value={subject}
          onChange={(event) => setSubject(event.target.value)}
          disabled={!editable || sendPending}
        />
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Label htmlFor={`custom-email-body-${cardId}`}>
            Cuerpo (Markdown)
          </Label>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => setShowPreview((value) => !value)}
          >
            {showPreview ? "Ocultar vista previa" : "Ver vista previa"}
          </Button>
        </div>
        <Textarea
          id={`custom-email-body-${cardId}`}
          value={body}
          onChange={(event) => setBody(event.target.value)}
          disabled={!editable || sendPending}
          rows={14}
          className="font-mono text-xs leading-5"
        />
      </div>

      {showPreview ? (
        <div className="rounded-md border bg-muted/20 p-3">
          <p className="text-muted-foreground mb-2 text-xs font-medium tracking-wide uppercase">
            Vista previa
          </p>
          <MarkdownContent content={body} />
        </div>
      ) : null}

      {editable ? (
        <p className="text-muted-foreground text-xs">
          {saveStatus === "saving"
            ? "Guardando borrador…"
            : saveStatus === "saved"
              ? "Borrador guardado"
              : saveStatus === "error"
                ? "No se pudo guardar el borrador"
                : "Los cambios se guardan solos"}
        </p>
      ) : null}

      {recipientCount != null ? (
        <div className="space-y-1 text-sm">
          <p>
            Destinatarios: <strong>{recipientCount}</strong>
          </p>
          {sampleNames.length > 0 ? (
            <p className="text-muted-foreground text-xs">
              Ejemplos: {sampleNames.join(", ")}
              {recipientCount > sampleNames.length ? "…" : ""}
            </p>
          ) : null}
        </div>
      ) : null}

      {editable ? (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={previewPending || sendPending}
            onClick={runPreview}
          >
            {previewPending ? "Consultando…" : "Actualizar destinatarios"}
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={sendPending || !subject.trim() || !body.trim()}
            onClick={() => {
              if (recipientCount == null) {
                toast.message(
                  "Consulta primero los destinatarios para confirmar el conteo",
                );
                runPreview();
                return;
              }
              if (recipientCount === 0) {
                toast.error("No hay destinatarios para enviar");
                return;
              }
              setConfirmOpen(true);
            }}
          >
            {sendPending ? "Enviando…" : "Enviar correo"}
          </Button>
        </div>
      ) : null}

      {editable ? (
        <CompetitorEmailFallback
          boardId={board.id}
          alreadySent={alreadySent}
          disabled={sendPending || !subject.trim() || !body.trim()}
          filenameBase="correo-personalizado"
          onFetchHtml={async () => {
            const result = await previewCustomEmailHtml({
              boardId: board.id,
              cardId,
              subject,
              body,
            });
            if (!result.ok) return result;
            return { ok: true, html: result.html };
          }}
          onMarkManual={async (confirmResend) => {
            const result = await markCustomEmailSentManually({
              boardId: board.id,
              cardId,
              subject,
              body,
              recipientCount: recipientCount ?? undefined,
              confirmResend,
            });
            if (result.ok) applySent(result.recipientCount);
            return result;
          }}
        />
      ) : null}

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {alreadySent
                ? "Reenviar correo personalizado"
                : "Enviar correo personalizado"}
            </DialogTitle>
            <DialogDescription>
              {alreadySent
                ? `Este correo ya se envió antes. ¿Reenviar ahora a ${recipientCount ?? "?"} competidores?`
                : `Se enviará a ${recipientCount ?? "?"} competidores (un correo por persona).`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="ghost" disabled={sendPending}>
                Cancelar
              </Button>
            </DialogClose>
            <Button
              disabled={sendPending}
              onClick={() => runSend(alreadySent)}
            >
              {sendPending
                ? "Enviando…"
                : alreadySent
                  ? "Reenviar"
                  : "Enviar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

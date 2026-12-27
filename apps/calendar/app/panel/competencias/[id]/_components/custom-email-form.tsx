"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { CompetitionEmailHistory } from "@workspace/ui/components/competition-email-history";
import { CompetitionEmailSendRequestPanel } from "@workspace/ui/components/competition-email-send-request";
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
  approveCustomEmailSendRequest,
  loadCustomEmailDraft,
  loadCustomEmailSendDetail,
  markCustomEmailSentManually,
  previewCustomEmailHtml,
  previewCustomEmailRecipients,
  rejectCustomEmailSendRequest,
  saveCustomEmailDraft,
  sendCustomEmail,
  type CustomEmailDraftData,
} from "../_actions/custom-email-actions";
import { CompetitorEmailFallback } from "./competitor-email-fallback";
import { MarkdownContent } from "./markdown-content";

type SaveStatus = "idle" | "saving" | "saved" | "error";

export function CustomEmailForm({
  competitionId,
  recipientsHref,
}: {
  competitionId: number;
  recipientsHref?: string;
}) {
  const router = useRouter();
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
    void loadCustomEmailDraft({ competitionId }).then((result) => {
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
  }, [competitionId]);

  const persistDraft = React.useCallback(
    async (next: { subject: string; body: string }) => {
      const generation = ++saveGenerationRef.current;
      setSaveStatus("saving");
      const result = await saveCustomEmailDraft({
        competitionId,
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
    [competitionId],
  );

  React.useEffect(() => {
    if (skipAutosaveRef.current) {
      skipAutosaveRef.current = false;
      return;
    }
    if (!data || data.pendingRequest) return;
    const handle = window.setTimeout(() => {
      void persistDraft({ subject, body });
    }, 800);
    return () => window.clearTimeout(handle);
  }, [subject, body, data, persistDraft]);

  if (loadError) {
    return (
      <section className="space-y-2 rounded-lg border border-dashed p-4">
        <p className="text-sm text-rose-700">{loadError}</p>
      </section>
    );
  }

  if (!data) {
    return (
      <section className="space-y-2 rounded-lg border p-4">
        <p className="text-muted-foreground text-sm">Cargando borrador…</p>
      </section>
    );
  }

  const pending = data.pendingRequest;
  const alreadySent = Boolean(data.sentAt);
  const canCompose = !pending;
  const canSend = (data.canSend || data.canRequestSend) && canCompose;
  const sendLabel = data.canRequestSend ? "Solicitar envío" : "Enviar correo";

  const runPreview = () => {
    startPreview(async () => {
      const result = await previewCustomEmailRecipients({ competitionId });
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
    void loadCustomEmailDraft({ competitionId }).then((reload) => {
      if (reload.ok) setData(reload.data);
    });
    router.refresh();
  };

  const runSend = (confirmResend: boolean) => {
    startSend(async () => {
      const result = await sendCustomEmail({
        competitionId,
        subject,
        body,
        confirmResend,
      });
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      setConfirmOpen(false);
      if (!result.requested) applySent(result.recipientCount);
      else {
        void loadCustomEmailDraft({ competitionId }).then((reload) => {
          if (reload.ok) setData(reload.data);
        });
      }
      toast.success(result.message);
    });
  };

  return (
    <section className="bg-card space-y-4 rounded-lg border p-4 shadow-sm md:p-5">
      <div>
        <p className="text-muted-foreground text-sm leading-5">
          Aviso ad hoc a competidores aceptados en la WCA (un correo por
          persona). El cuerpo admite Markdown.
        </p>
      </div>

      {pending ? (
        <CompetitionEmailSendRequestPanel
          pending={pending}
          canReview={data.canReview}
          busy={sendPending}
          onApprove={() => {
            startSend(async () => {
              const result = await approveCustomEmailSendRequest({
                competitionId,
                requestId: pending.id,
              });
              if (!result.ok) {
                toast.error(result.message);
                return;
              }
              toast.success(result.message);
              applySent(result.recipientCount);
            });
          }}
          onReject={() => {
            startSend(async () => {
              const result = await rejectCustomEmailSendRequest({
                competitionId,
                requestId: pending.id,
              });
              if (!result.ok) {
                toast.error(result.message);
                return;
              }
              toast.success(result.message);
              const reload = await loadCustomEmailDraft({ competitionId });
              if (reload.ok) setData(reload.data);
              router.refresh();
            });
          }}
        />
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

      {data ? (
        <CompetitionEmailHistory
          sends={data.history}
          loadDetail={(sendId) =>
            loadCustomEmailSendDetail({ competitionId, sendId })
          }
        />
      ) : null}

      <div className="space-y-2">
        <Label htmlFor="custom-email-subject">Asunto</Label>
        <Input
          id="custom-email-subject"
          value={subject}
          onChange={(event) => setSubject(event.target.value)}
          disabled={sendPending || !canCompose}
        />
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Label htmlFor="custom-email-body">Cuerpo (Markdown)</Label>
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
          id="custom-email-body"
          value={body}
          onChange={(event) => setBody(event.target.value)}
          disabled={sendPending || !canCompose}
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

      <p className="text-muted-foreground text-xs">
        {saveStatus === "saving"
          ? "Guardando borrador…"
          : saveStatus === "saved"
            ? "Borrador guardado"
            : saveStatus === "error"
              ? "No se pudo guardar el borrador"
              : "Los cambios se guardan solos"}
      </p>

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

      {canCompose ? (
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
          {canSend ? (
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
              {sendPending ? "Enviando…" : sendLabel}
            </Button>
          ) : null}
        </div>
      ) : null}

      {canSend ? (
      <CompetitorEmailFallback
        competitionId={competitionId}
        recipientsHref={recipientsHref}
        alreadySent={alreadySent}
        disabled={sendPending || !subject.trim() || !body.trim()}
        filenameBase="correo-personalizado"
        onFetchHtml={async () => {
          const result = await previewCustomEmailHtml({
            competitionId,
            subject,
            body,
          });
          if (!result.ok) return result;
          return { ok: true, html: result.html };
        }}
        onMarkManual={async (confirmResend) => {
          const result = await markCustomEmailSentManually({
            competitionId,
            subject,
            body,
            recipientCount: recipientCount ?? undefined,
            confirmResend,
          });
          if (result.ok) {
            if (!result.requested) applySent(result.recipientCount);
            else {
              void loadCustomEmailDraft({ competitionId }).then((reload) => {
                if (reload.ok) setData(reload.data);
              });
            }
          }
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
                : `${sendLabel} del correo personalizado`}
            </DialogTitle>
            <DialogDescription>
              {alreadySent
                ? `Este correo ya se envió antes. ¿${data.canRequestSend ? "Solicitar el reenvío" : "Reenviar ahora"} a ${recipientCount ?? "?"} competidores?`
                : data.canRequestSend
                  ? `Se pedirá a un delegado que apruebe el envío a ${recipientCount ?? "?"} competidores (un correo por persona).`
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
                  : sendLabel}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

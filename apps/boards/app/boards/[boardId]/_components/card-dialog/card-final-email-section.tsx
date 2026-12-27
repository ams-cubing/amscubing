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
  approveFinalEmailSendRequest,
  loadFinalEmailCard,
  loadFinalEmailSendDetail,
  markFinalEmailSentManually,
  previewFinalEmail,
  previewFinalEmailHtml,
  previewFinalEmailRecipients,
  rejectFinalEmailSendRequest,
  saveFinalEmailDraft,
  sendFinalEmail,
  type FinalEmailDraftData,
  type FinalEmailPreview,
} from "../../_actions/final-email-actions";
import { isFinalEmailCard } from "../../_lib/final-email-card";
import type { BoardDetail } from "../../_lib/types";
import { CompetitorEmailFallback } from "./competitor-email-fallback";

export { isFinalEmailCard };

/** Must match `BUDGET_SUMMARY_PLACEHOLDER` in `@workspace/email`. */
const BUDGET_SUMMARY_PLACEHOLDER = "{{resumen_gastos}}";

type SaveStatus = "idle" | "saving" | "saved" | "error";

export function CardFinalEmailSection({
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
  const [data, setData] = React.useState<FinalEmailDraftData | null>(null);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [subject, setSubject] = React.useState("");
  const [body, setBody] = React.useState("");
  const [certificatesUrl, setCertificatesUrl] = React.useState("");
  const [photosUrl, setPhotosUrl] = React.useState("");
  const [saveStatus, setSaveStatus] = React.useState<SaveStatus>("idle");
  const [showPreview, setShowPreview] = React.useState(true);
  const [emailPreview, setEmailPreview] =
    React.useState<FinalEmailPreview | null>(null);
  const [emailPreviewLoading, setEmailPreviewLoading] = React.useState(false);
  const previewGenerationRef = React.useRef(0);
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
    void loadFinalEmailCard({ boardId: board.id, cardId }).then((result) => {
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
      setCertificatesUrl(result.data.certificatesUrl);
      setPhotosUrl(result.data.photosUrl);
      setRecipientCount(null);
      setSampleNames([]);
      setSaveStatus("idle");
    });
    return () => {
      cancelled = true;
    };
  }, [board.id, cardId, competition?.id]);

  const draftPayload = React.useCallback(
    () => ({
      subject,
      body,
      certificatesUrl,
      photosUrl,
    }),
    [subject, body, certificatesUrl, photosUrl],
  );

  const persistDraft = React.useCallback(async () => {
    if (!data?.canSend || data.pendingRequest || readOnly) return;
    const generation = ++saveGenerationRef.current;
    setSaveStatus("saving");
    const result = await saveFinalEmailDraft({
      boardId: board.id,
      cardId,
      ...draftPayload(),
    });
    if (generation !== saveGenerationRef.current) return;
    if (result.ok) {
      setSaveStatus("saved");
    } else {
      setSaveStatus("error");
      toast.error(result.message);
    }
  }, [board.id, cardId, data?.canSend, data?.pendingRequest, draftPayload, readOnly]);

  React.useEffect(() => {
    if (skipAutosaveRef.current) {
      skipAutosaveRef.current = false;
      return;
    }
    if (!data?.canSend || data.pendingRequest || readOnly) return;
    const handle = window.setTimeout(() => {
      void persistDraft();
    }, 800);
    return () => window.clearTimeout(handle);
  }, [data?.canSend, data?.pendingRequest, draftPayload, persistDraft, readOnly]);

  // Vista previa completa: el HTML exacto que recibirán los competidores.
  const canPreviewEmail = Boolean(data?.canSend);
  React.useEffect(() => {
    if (!canPreviewEmail || !showPreview) return;
    if (!subject.trim() || !body.trim()) return;
    const generation = ++previewGenerationRef.current;
    setEmailPreviewLoading(true);
    const handle = window.setTimeout(() => {
      void previewFinalEmail({
        boardId: board.id,
        cardId,
        ...draftPayload(),
      }).then((result) => {
        if (generation !== previewGenerationRef.current) return;
        setEmailPreviewLoading(false);
        if (result.ok) {
          setEmailPreview(result.preview);
        } else {
          toast.error(result.message);
        }
      });
    }, 1000);
    return () => window.clearTimeout(handle);
  }, [
    board.id,
    cardId,
    canPreviewEmail,
    showPreview,
    subject,
    body,
    draftPayload,
  ]);

  if (!competition) {
    return (
      <section className="space-y-2 rounded-lg border border-dashed p-4">
        <h3 className="text-sm font-semibold">Correo de agradecimiento</h3>
        <p className="text-muted-foreground text-sm">
          Este tablero no está ligado a una competencia.
        </p>
      </section>
    );
  }

  if (loadError) {
    return (
      <section className="space-y-2 rounded-lg border border-dashed p-4">
        <h3 className="text-sm font-semibold">Correo de agradecimiento</h3>
        <p className="text-sm text-rose-700">{loadError}</p>
      </section>
    );
  }

  if (!data) {
    return (
      <section className="space-y-2 rounded-lg border p-4">
        <h3 className="text-sm font-semibold">Correo de agradecimiento</h3>
        <p className="text-muted-foreground text-sm">Cargando borrador…</p>
      </section>
    );
  }

  const pending = data.pendingRequest;
  const editable = data.canSend && !readOnly && !pending;
  const sendLabel = data.canRequestSend ? "Solicitar envío" : "Enviar correo";
  const alreadySent = Boolean(data.sentAt);

  const runPreview = () => {
    startPreview(async () => {
      const result = await previewFinalEmailRecipients({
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

  const runSend = (confirmResend: boolean) => {
    startSend(async () => {
      const result = await sendFinalEmail({
        boardId: board.id,
        cardId,
        subject,
        body,
        certificatesUrl,
        photosUrl,
        confirmResend,
      });
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      setConfirmOpen(false);
      if (!result.requested) {
        setRecipientCount(result.recipientCount);
      }
      toast.success(result.message);
      void loadFinalEmailCard({ boardId: board.id, cardId }).then((reload) => {
        if (reload.ok) setData(reload.data);
      });
      router.refresh();
    });
  };

  return (
    <section className="space-y-4 rounded-lg border p-4">
      <div>
        <h3 className="text-sm font-semibold">Correo de agradecimiento</h3>
        <p className="text-muted-foreground mt-1 text-xs leading-5">
          Se envía solo a competidores que aparecen en los resultados del WCIF
          (un correo por persona). El cuerpo admite Markdown; al enviar se
          insertan el logo de la competencia, el equipo y la tabla del resumen
          de gastos.
        </p>
      </div>

      {!data.canSend ? (
        <p className="text-muted-foreground text-sm">
          Solo delegados u organizadores de la competencia pueden ver y editar
          este correo.
        </p>
      ) : null}

      {!data.canSend ? null : (
        <>
      {pending ? (
        <CompetitionEmailSendRequestPanel
          pending={pending}
          canReview={data.canReview && !readOnly}
          busy={sendPending}
          onApprove={() => {
            startSend(async () => {
              const result = await approveFinalEmailSendRequest({
                boardId: board.id,
                cardId,
                requestId: pending.id,
              });
              if (!result.ok) {
                toast.error(result.message);
                return;
              }
              toast.success(result.message);
              const reload = await loadFinalEmailCard({
                boardId: board.id,
                cardId,
              });
              if (reload.ok) setData(reload.data);
              router.refresh();
            });
          }}
          onReject={() => {
            startSend(async () => {
              const result = await rejectFinalEmailSendRequest({
                boardId: board.id,
                cardId,
                requestId: pending.id,
              });
              if (!result.ok) {
                toast.error(result.message);
                return;
              }
              toast.success(result.message);
              const reload = await loadFinalEmailCard({
                boardId: board.id,
                cardId,
              });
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

      {data.canSend ? (
        <CompetitionEmailHistory
          sends={data.history}
          loadDetail={(sendId) =>
            loadFinalEmailSendDetail({
              boardId: board.id,
              cardId,
              sendId,
            })
          }
        />
      ) : null}

      {data.sponsorNames.length > 0 ? (
        <p className="text-muted-foreground text-xs">
          Patrocinadores en el borrador: {data.sponsorNames.join(", ")}
        </p>
      ) : (
        <p className="text-muted-foreground text-xs">
          Sin patrocinadores en la tarjeta de patrocinios; puedes mencionarlos
          manualmente en el cuerpo.
        </p>
      )}

      {data.hasBudgetSummary && data.budgetSummaryHtml ? (
        <div className="space-y-2 rounded-md border p-3">
          <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
            Resumen de gastos (informe final aprobado)
          </p>
          <p className="text-muted-foreground text-xs leading-5">
            Esta tabla se inserta en el correo donde aparece{" "}
            <code className="text-[11px]">{BUDGET_SUMMARY_PLACEHOLDER}</code>.
          </p>
          <div
            className="overflow-x-auto rounded-md border bg-white p-2"
            dangerouslySetInnerHTML={{ __html: data.budgetSummaryHtml }}
          />
        </div>
      ) : (
        <p className="text-muted-foreground text-xs leading-5">
          El resumen de gastos aparecerá aquí y en el correo cuando el
          delegado apruebe el Informe final de costos.
        </p>
      )}

      <div className="space-y-2">
        <Label htmlFor={`final-email-subject-${cardId}`}>Asunto</Label>
        <Input
          id={`final-email-subject-${cardId}`}
          value={subject}
          onChange={(event) => setSubject(event.target.value)}
          disabled={!editable || sendPending}
        />
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Label htmlFor={`final-email-body-${cardId}`}>Cuerpo (Markdown)</Label>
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
          id={`final-email-body-${cardId}`}
          value={body}
          onChange={(event) => setBody(event.target.value)}
          disabled={!editable || sendPending}
          rows={16}
          className="font-mono text-xs leading-5"
        />
        <p className="text-muted-foreground text-xs">
          Usa{" "}
          <code className="text-[11px]">{BUDGET_SUMMARY_PLACEHOLDER}</code> donde
          quieras la tabla de gastos.
        </p>
      </div>

      {showPreview ? (
        <div className="space-y-2 rounded-md border bg-muted/20 p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
              Vista previa del correo completo
            </p>
            {emailPreviewLoading ? (
              <span className="text-muted-foreground text-xs">
                Actualizando…
              </span>
            ) : null}
          </div>
          {!canPreviewEmail ? (
            <p className="text-muted-foreground text-sm">
              Solo organizadores o delegados pueden ver la vista previa completa
              del correo.
            </p>
          ) : emailPreview ? (
            <>
              <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-xs leading-5 [&_dd]:wrap-anywhere">
                <dt className="text-muted-foreground">De</dt>
                <dd>
                  {emailPreview.fromName} &lt;{emailPreview.fromAddress}&gt;
                </dd>
                <dt className="text-muted-foreground">Responder a</dt>
                <dd>
                  {emailPreview.replyTo ? (
                    emailPreview.replyTo
                  ) : (
                    <span className="text-muted-foreground">
                      el correo de quien envíe
                    </span>
                  )}
                </dd>
                <dt className="text-muted-foreground">Para</dt>
                <dd>
                  {recipientCount != null
                    ? `${recipientCount} competidores que compitieron (un correo por persona)`
                    : "Competidores que compitieron según el WCIF (un correo por persona)"}
                </dd>
                <dt className="text-muted-foreground">Asunto</dt>
                <dd className="font-medium">{emailPreview.subject}</dd>
              </dl>
              <p className="text-muted-foreground text-xs leading-5">
                El correo sale desde la dirección de la AMS (
                {emailPreview.fromAddress}), que no recibe mensajes. Las
                respuestas de los competidores llegan al correo de quien lo
                envía.
              </p>
              <iframe
                title="Vista previa del correo final"
                srcDoc={emailPreview.html}
                sandbox=""
                className="h-[560px] w-full rounded-md border bg-white"
              />
            </>
          ) : (
            <p className="text-muted-foreground text-sm">
              {emailPreviewLoading
                ? "Generando vista previa…"
                : "Escribe un asunto y un cuerpo para ver la vista previa."}
            </p>
          )}
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor={`final-email-certs-${cardId}`}>
            Reconocimientos / Drive (opcional)
          </Label>
          <Input
            id={`final-email-certs-${cardId}`}
            type="url"
            value={certificatesUrl}
            onChange={(event) => setCertificatesUrl(event.target.value)}
            disabled={!editable || sendPending}
            placeholder="https://"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor={`final-email-photos-${cardId}`}>
            Fotos (opcional)
          </Label>
          <Input
            id={`final-email-photos-${cardId}`}
            type="url"
            value={photosUrl}
            onChange={(event) => setPhotosUrl(event.target.value)}
            disabled={!editable || sendPending}
            placeholder="https://"
          />
        </div>
      </div>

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
            {sendPending ? "Enviando…" : sendLabel}
          </Button>
        </div>
      ) : null}

      {editable ? (
        <CompetitorEmailFallback
          boardId={board.id}
          alreadySent={alreadySent}
          disabled={sendPending || !subject.trim() || !body.trim()}
          filenameBase="correo-final"
          competedOnly
          onFetchHtml={async () => {
            const result = await previewFinalEmailHtml({
              boardId: board.id,
              cardId,
              subject,
              body,
              certificatesUrl,
              photosUrl,
            });
            if (!result.ok) return result;
            return { ok: true, html: result.html };
          }}
          onMarkManual={async (confirmResend) => {
            const result = await markFinalEmailSentManually({
              boardId: board.id,
              cardId,
              subject,
              body,
              certificatesUrl,
              photosUrl,
              confirmResend,
            });
            if (result.ok) {
              if (!result.requested) {
                setRecipientCount(result.recipientCount);
              }
              void loadFinalEmailCard({ boardId: board.id, cardId }).then(
                (reload) => {
                  if (reload.ok) setData(reload.data);
                },
              );
              router.refresh();
            }
            return result;
          }}
        />
      ) : null}

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {alreadySent ? "Reenviar correo final" : sendLabel}
            </DialogTitle>
            <DialogDescription>
              {alreadySent
                ? `Este correo ya se envió antes. ¿${data.canRequestSend ? "Solicitar el reenvío" : "Reenviar ahora"} a ${recipientCount ?? "?"} competidores?`
                : data.canRequestSend
                  ? `Se pedirá a un delegado que apruebe el envío a ${recipientCount ?? "?"} competidores (un correo por persona).`
                  : `Se enviará a ${recipientCount ?? "?"} competidores (un correo por persona).`}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1 text-sm">
            <p>
              <span className="text-muted-foreground">Enviado desde: </span>
              {emailPreview
                ? `${emailPreview.fromName} <${emailPreview.fromAddress}>`
                : "Asociación Mexicana de Speedcubing <no-reply@amscubing.org>"}
            </p>
            <p>
              <span className="text-muted-foreground">
                Las respuestas llegarán a:{" "}
              </span>
              {emailPreview?.replyTo ?? "tu correo de la cuenta"}
            </p>
            <p>
              <span className="text-muted-foreground">Asunto: </span>
              {subject}
            </p>
          </div>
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
        </>
      )}
    </section>
  );
}

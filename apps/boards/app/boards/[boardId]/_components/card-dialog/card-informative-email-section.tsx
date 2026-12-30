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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select";
import { Textarea } from "@workspace/ui/components/textarea";

import {
  approveInformativeEmailSendRequest,
  loadInformativeEmailCard,
  loadInformativeEmailSendDetail,
  markInformativeEmailSentManually,
  previewInformativeEmail,
  previewInformativeEmailRecipients,
  rejectInformativeEmailSendRequest,
  resetInformativeEmailDraft,
  saveInformativeEmailDraft,
  sendInformativeEmail,
  type InformativeEmailDraftData,
  type InformativeEmailPreview,
} from "../../_actions/informative-email-actions";
import { isInformativeEmailCard } from "../../_lib/informative-email-card";
import type { BoardDetail } from "../../_lib/types";
import { CompetitorEmailFallback } from "./competitor-email-fallback";

export { isInformativeEmailCard };

type SaveStatus = "idle" | "saving" | "saved" | "error";

export function CardInformativeEmailSection({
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
  const [data, setData] = React.useState<InformativeEmailDraftData | null>(
    null,
  );
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [subject, setSubject] = React.useState("");
  const [body, setBody] = React.useState("");
  const [updateNote, setUpdateNote] = React.useState("");
  const [mapsUrl, setMapsUrl] = React.useState("");
  const [parking, setParking] = React.useState("");
  const [unofficialEvents, setUnofficialEvents] = React.useState("");
  const [thanks, setThanks] = React.useState("");
  const [template, setTemplate] =
    React.useState<InformativeEmailDraftData["template"]>("cubingmexico");
  const [saveStatus, setSaveStatus] = React.useState<SaveStatus>("idle");
  const [showPreview, setShowPreview] = React.useState(true);
  const [emailPreview, setEmailPreview] =
    React.useState<InformativeEmailPreview | null>(null);
  const [emailPreviewLoading, setEmailPreviewLoading] = React.useState(false);
  const previewGenerationRef = React.useRef(0);
  const [recipientCount, setRecipientCount] = React.useState<number | null>(
    null,
  );
  const [sampleNames, setSampleNames] = React.useState<string[]>([]);
  const [previewPending, startPreview] = React.useTransition();
  const [sendPending, startSend] = React.useTransition();
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [resetOpen, setResetOpen] = React.useState(false);
  const [resetPending, startReset] = React.useTransition();
  const skipAutosaveRef = React.useRef(true);
  const saveGenerationRef = React.useRef(0);

  React.useEffect(() => {
    let cancelled = false;
    setLoadError(null);
    void loadInformativeEmailCard({ boardId: board.id, cardId }).then(
      (result) => {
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
        setUpdateNote(result.data.updateNote);
        setMapsUrl(result.data.mapsUrl);
        setParking(result.data.parking);
        setUnofficialEvents(result.data.unofficialEvents);
        setThanks(result.data.thanks);
        setTemplate(result.data.template);
        setRecipientCount(null);
        setSampleNames([]);
        setSaveStatus("idle");
      },
    );
    return () => {
      cancelled = true;
    };
  }, [board.id, cardId, competition?.id]);

  const draftPayload = React.useCallback(
    () => ({
      subject,
      body,
      updateNote,
      mapsUrl,
      parking,
      unofficialEvents,
      thanks,
      template,
    }),
    [
      subject,
      body,
      updateNote,
      mapsUrl,
      parking,
      unofficialEvents,
      thanks,
      template,
    ],
  );

  const persistDraft = React.useCallback(async () => {
    if (!data?.canEdit || readOnly) return;
    const generation = ++saveGenerationRef.current;
    setSaveStatus("saving");
    const result = await saveInformativeEmailDraft({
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
  }, [board.id, cardId, data?.canEdit, draftPayload, readOnly]);

  React.useEffect(() => {
    if (skipAutosaveRef.current) {
      skipAutosaveRef.current = false;
      return;
    }
    if (!data?.canEdit || readOnly) return;
    const handle = window.setTimeout(() => {
      void persistDraft();
    }, 800);
    return () => window.clearTimeout(handle);
  }, [data?.canEdit, draftPayload, persistDraft, readOnly]);

  // Vista previa completa: el HTML exacto que recibirán los competidores.
  const hasData = data != null;
  React.useEffect(() => {
    if (!hasData || !showPreview || !data?.canEdit) return;
    if (!subject.trim() || !body.trim()) return;
    const generation = ++previewGenerationRef.current;
    setEmailPreviewLoading(true);
    const handle = window.setTimeout(() => {
      void previewInformativeEmail({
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
    data?.canEdit,
    hasData,
    showPreview,
    subject,
    body,
    draftPayload,
  ]);

  if (!competition) {
    return (
      <section className="space-y-2 rounded-lg border border-dashed p-4">
        <h3 className="text-sm font-semibold">Correo informativo</h3>
        <p className="text-muted-foreground text-sm">
          Este tablero no está ligado a una competencia.
        </p>
      </section>
    );
  }

  if (loadError) {
    return (
      <section className="space-y-2 rounded-lg border border-dashed p-4">
        <h3 className="text-sm font-semibold">Correo informativo</h3>
        <p className="text-sm text-rose-700">{loadError}</p>
      </section>
    );
  }

  if (!data) {
    return (
      <section className="space-y-2 rounded-lg border p-4">
        <h3 className="text-sm font-semibold">Correo informativo</h3>
        <p className="text-muted-foreground text-sm">Cargando borrador…</p>
      </section>
    );
  }

  const pending = data.pendingRequest;
  const editable = data.canEdit && !readOnly && !pending;
  const canSend = (data.canSend || data.canRequestSend) && !readOnly && !pending;
  const sendLabel = data.canRequestSend ? "Solicitar envío" : "Enviar";
  const alreadySent = Boolean(data.sentAt);
  const checkInHref = `/boards/${board.id}/registro/check-in`;
  const hasWcaAuto =
    Boolean(data.address?.trim()) ||
    Boolean(data.checkIn?.trim()) ||
    Boolean(data.tutorialTime?.trim()) ||
    Boolean(data.scheduleOverview?.trim());

  const runPreview = () => {
    startPreview(async () => {
      const result = await previewInformativeEmailRecipients({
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
      const result = await sendInformativeEmail({
        boardId: board.id,
        cardId,
        ...draftPayload(),
        confirmResend,
      });
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      setConfirmOpen(false);
      if (!result.requested) {
        setRecipientCount(result.recipientCount);
        setData((prev) =>
          prev
            ? {
                ...prev,
                sentAt: new Date().toISOString(),
                sentRecipientCount: result.recipientCount,
              }
            : prev,
        );
      }
      toast.success(result.message);
      void loadInformativeEmailCard({ boardId: board.id, cardId }).then(
        (reload) => {
          if (reload.ok) {
            setData(reload.data);
          }
        },
      );
      router.refresh();
    });
  };

  return (
    <section className="space-y-4 rounded-lg border p-4">
      <div>
        <h3 className="text-sm font-semibold">Correo informativo</h3>
        <p className="text-muted-foreground mt-1 text-xs leading-5">
          Se envía a competidores aceptados en la WCA (un correo por persona).
          El cuerpo admite Markdown; el pie con el logo de la competencia y el
          equipo se agrega al enviar. Dirección, check-in, tutorial y resumen
          de horario salen de la WCA.
        </p>
      </div>

      {!data.canEdit ? (
        <p className="text-muted-foreground text-sm">
          Solo delegados u organizadores de la competencia pueden ver y editar
          este correo.
        </p>
      ) : data.canRequestSend ? (
        <p className="text-muted-foreground text-sm">
          Prepara el borrador y solicita el envío. Un delegado de la
          competencia debe aprobarlo, salvo que te hayan autorizado a enviar
          sin aprobación.
        </p>
      ) : null}

      {pending ? (
        <CompetitionEmailSendRequestPanel
          pending={pending}
          canReview={data.canReview && !readOnly}
          busy={sendPending}
          onApprove={() => {
            startSend(async () => {
              const result = await approveInformativeEmailSendRequest({
                boardId: board.id,
                cardId,
                requestId: pending.id,
              });
              if (!result.ok) {
                toast.error(result.message);
                return;
              }
              toast.success(result.message);
              const reload = await loadInformativeEmailCard({
                boardId: board.id,
                cardId,
              });
              if (reload.ok) setData(reload.data);
              router.refresh();
            });
          }}
          onReject={() => {
            startSend(async () => {
              const result = await rejectInformativeEmailSendRequest({
                boardId: board.id,
                cardId,
                requestId: pending.id,
              });
              if (!result.ok) {
                toast.error(result.message);
                return;
              }
              toast.success(result.message);
              const reload = await loadInformativeEmailCard({
                boardId: board.id,
                cardId,
              });
              if (reload.ok) setData(reload.data);
              router.refresh();
            });
          }}
        />
      ) : null}

      {!data.canEdit ? null : (
        <>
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

      {data.canEdit ? (
        <CompetitionEmailHistory
          sends={data.history}
          loadDetail={(sendId) =>
            loadInformativeEmailSendDetail({
              boardId: board.id,
              cardId,
              sendId,
            })
          }
        />
      ) : null}

      {data.canEdit ? (
        <div>
          <Button type="button" size="sm" variant="outline" asChild>
            <a href={checkInHref} target="_blank" rel="noreferrer">
              Descargar lista de registro (CSV)
            </a>
          </Button>
        </div>
      ) : null}

      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[16rem] flex-1 space-y-2">
          <Label htmlFor={`info-email-template-${cardId}`}>Plantilla</Label>
          <Select
            value={template}
            onValueChange={(value) =>
              setTemplate(value === "wca" ? "wca" : "cubingmexico")
            }
            disabled={!editable || sendPending || resetPending}
          >
            <SelectTrigger
              id={`info-email-template-${cardId}`}
              className="w-full"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="cubingmexico">
                Cubing México Live (predeterminada)
              </SelectItem>
              <SelectItem value="wca">WCA ILR y Competition Groups</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {editable ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={sendPending || resetPending}
            onClick={() => setResetOpen(true)}
          >
            Restablecer borrador
          </Button>
        ) : null}
      </div>

      <div className="space-y-2">
        <Label htmlFor={`info-email-subject-${cardId}`}>Asunto</Label>
        <Input
          id={`info-email-subject-${cardId}`}
          value={subject}
          onChange={(event) => setSubject(event.target.value)}
          disabled={!editable || sendPending}
        />
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Label htmlFor={`info-email-body-${cardId}`}>Cuerpo (Markdown)</Label>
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
          id={`info-email-body-${cardId}`}
          value={body}
          onChange={(event) => setBody(event.target.value)}
          disabled={!editable || sendPending}
          rows={14}
          className="font-mono text-xs leading-5"
        />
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
          {emailPreview ? (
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
                      el correo del delegado que apruebe y envíe
                    </span>
                  )}
                </dd>
                <dt className="text-muted-foreground">Para</dt>
                <dd>
                  {recipientCount != null
                    ? `${recipientCount} competidores aceptados en la WCA (un correo por persona)`
                    : "Competidores aceptados en la WCA (un correo por persona)"}
                </dd>
                <dt className="text-muted-foreground">Asunto</dt>
                <dd className="font-medium">{emailPreview.subject}</dd>
              </dl>
              <p className="text-muted-foreground text-xs leading-5">
                El correo sale desde la dirección de la AMS (
                {emailPreview.fromAddress}), que no recibe mensajes. Las
                respuestas de los competidores llegan al correo del delegado que
                lo envía.
              </p>
              <iframe
                title="Vista previa del correo informativo"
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

      {hasWcaAuto ? (
        <div className="space-y-2 rounded-md border border-dashed bg-muted/10 p-3 text-xs leading-5">
          <p className="font-medium">Datos tomados de la WCA</p>
          {data.address?.trim() ? (
            <p>
              <span className="text-muted-foreground">Dirección: </span>
              {data.address.trim()}
            </p>
          ) : null}
          {data.checkIn?.trim() ? (
            <p>
              <span className="text-muted-foreground">Check-in: </span>
              {data.checkIn.trim()}
            </p>
          ) : null}
          {data.tutorialTime?.trim() ? (
            <p>
              <span className="text-muted-foreground">Tutorial: </span>
              {data.tutorialTime.trim()}
            </p>
          ) : null}
          {data.scheduleUrl?.trim() ? (
            <p>
              <span className="text-muted-foreground">Horario: </span>
              <a
                href={data.scheduleUrl.trim()}
                target="_blank"
                rel="noreferrer"
                className="break-all underline"
              >
                {data.scheduleUrl.trim()}
              </a>
            </p>
          ) : null}
          {data.scheduleOverview?.trim() ? (
            <div className="space-y-1">
              <p className="text-muted-foreground">Resumen del horario:</p>
              <pre className="whitespace-pre-wrap font-sans">
                {data.scheduleOverview.trim()}
              </pre>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor={`info-email-update-${cardId}`}>
            Actualización importante (opcional)
          </Label>
          <Textarea
            id={`info-email-update-${cardId}`}
            value={updateNote}
            onChange={(event) => setUpdateNote(event.target.value)}
            disabled={!editable || sendPending}
            rows={2}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor={`info-email-maps-${cardId}`}>Google Maps</Label>
          <Input
            id={`info-email-maps-${cardId}`}
            type="url"
            value={mapsUrl}
            onChange={(event) => setMapsUrl(event.target.value)}
            disabled={!editable || sendPending}
            placeholder="https://"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor={`info-email-parking-${cardId}`}>
            Estacionamiento
          </Label>
          <Input
            id={`info-email-parking-${cardId}`}
            value={parking}
            onChange={(event) => setParking(event.target.value)}
            disabled={!editable || sendPending}
          />
        </div>
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor={`info-email-unofficial-${cardId}`}>
            Eventos no oficiales (opcional)
          </Label>
          <Textarea
            id={`info-email-unofficial-${cardId}`}
            value={unofficialEvents}
            onChange={(event) => setUnofficialEvents(event.target.value)}
            disabled={!editable || sendPending}
            rows={2}
          />
        </div>
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor={`info-email-thanks-${cardId}`}>
            Agradecimientos (opcional)
          </Label>
          <Textarea
            id={`info-email-thanks-${cardId}`}
            value={thanks}
            onChange={(event) => setThanks(event.target.value)}
            disabled={!editable || sendPending}
            rows={2}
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

      {canSend && !readOnly ? (
        <CompetitorEmailFallback
          boardId={board.id}
          alreadySent={alreadySent}
          disabled={sendPending || !subject.trim() || !body.trim()}
          filenameBase="correo-informativo"
          onFetchHtml={async () => {
            const result = await previewInformativeEmail({
              boardId: board.id,
              cardId,
              subject,
              body,
              updateNote,
              mapsUrl,
              parking,
              unofficialEvents,
              thanks,
              template,
            });
            if (!result.ok) return result;
            return { ok: true, html: result.preview.html };
          }}
          onMarkManual={async (confirmResend) => {
            const result = await markInformativeEmailSentManually({
              boardId: board.id,
              cardId,
              subject,
              body,
              updateNote,
              mapsUrl,
              parking,
              unofficialEvents,
              thanks,
              template,
              confirmResend,
            });
            if (result.ok) {
              if (!result.requested) {
                setRecipientCount(result.recipientCount);
              }
              void loadInformativeEmailCard({
                boardId: board.id,
                cardId,
              }).then((reload) => {
                if (reload.ok) setData(reload.data);
              });
              router.refresh();
            }
            return result;
          }}
        />
      ) : null}

      <Dialog open={resetOpen} onOpenChange={setResetOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Restablecer borrador</DialogTitle>
            <DialogDescription>
              Se reemplazarán el asunto y el cuerpo con la plantilla
              seleccionada. Los campos opcionales se conservan.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="ghost" disabled={resetPending}>
                Cancelar
              </Button>
            </DialogClose>
            <Button
              disabled={resetPending}
              onClick={() => {
                startReset(async () => {
                  const result = await resetInformativeEmailDraft({
                    boardId: board.id,
                    cardId,
                    template,
                    updateNote,
                    mapsUrl,
                    parking,
                    unofficialEvents,
                    thanks,
                  });
                  if (!result.ok) {
                    toast.error(result.message);
                    return;
                  }
                  skipAutosaveRef.current = true;
                  setSubject(result.subject);
                  setBody(result.body);
                  setTemplate(result.template);
                  setResetOpen(false);
                  setSaveStatus("saved");
                  toast.success(result.message);
                });
              }}
            >
              {resetPending ? "Restableciendo…" : "Restablecer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {alreadySent
                ? "Reenviar correo informativo"
                : `${sendLabel} del correo informativo`}
            </DialogTitle>
            <DialogDescription>
              {alreadySent
                ? `Este correo ya se envió antes. ¿${data.canRequestSend ? "Solicitar el reenvío" : "Reenviar ahora"} a ${recipientCount ?? "?"} competidores?`
                : data.canRequestSend
                  ? `Se pedirá a un delegado que apruebe el envío a ${recipientCount ?? "?"} competidores (un correo por persona).`
                  : `Se enviará a ${recipientCount ?? "?"} competidores (un correo por persona) y la tarjeta quedará terminada.`}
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

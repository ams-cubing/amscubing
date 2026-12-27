"use client";

import * as React from "react";

import { Button } from "@workspace/ui/components/button";

export type CompetitionEmailPendingRequestView = {
  id: number;
  channel: "resend" | "manual";
  subject: string;
  html: string;
  requestedByName: string | null;
  requestedAt: string;
};

const dateTimeFormat = new Intl.DateTimeFormat("es-MX", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "America/Mexico_City",
});

export function CompetitionEmailSendRequestPanel({
  pending,
  canReview,
  busy,
  onApprove,
  onReject,
}: {
  pending: CompetitionEmailPendingRequestView;
  canReview: boolean;
  busy?: boolean;
  onApprove?: () => void;
  onReject?: () => void;
}) {
  const [showPreview, setShowPreview] = React.useState(false);

  return (
    <div className="space-y-3 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
      <p className="font-medium">
        Solicitud de envío pendiente
        {pending.channel === "manual" ? " (manual)" : ""}
      </p>
      <p>
        {pending.requestedByName ?? "Un organizador"} pidió enviar «
        {pending.subject}» el {dateTimeFormat.format(new Date(pending.requestedAt))}
        .
        {canReview
          ? " Revisa el contenido y aprueba o rechaza."
          : " Un delegado de la competencia debe aprobarla antes de que salga el correo."}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setShowPreview((value) => !value)}
        >
          {showPreview ? "Ocultar vista previa" : "Ver vista previa"}
        </Button>
        {canReview ? (
          <>
            <Button
              type="button"
              size="sm"
              disabled={busy}
              onClick={onApprove}
            >
              {busy ? "Enviando…" : "Aprobar y enviar"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={onReject}
            >
              Rechazar
            </Button>
          </>
        ) : null}
      </div>
      {showPreview ? (
        <iframe
          title="Vista previa de la solicitud de envío"
          srcDoc={pending.html}
          sandbox=""
          className="h-[360px] w-full rounded-md border bg-white"
        />
      ) : null}
    </div>
  );
}

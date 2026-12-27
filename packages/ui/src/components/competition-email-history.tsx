"use client";

import * as React from "react";

import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog";

export type CompetitionEmailHistoryItem = {
  id: number;
  channel: "resend" | "manual";
  status: "sent" | "partial" | "simulated";
  subject: string;
  sentAt: string;
  recipientCount: number;
  attemptedCount: number;
  sentByName: string | null;
};

export type CompetitionEmailHistoryDetail = CompetitionEmailHistoryItem & {
  html: string;
  replyTo: string | null;
  recipients: {
    name: string;
    email: string;
    status: "sent" | "failed";
  }[];
};

const dateTimeFormat = new Intl.DateTimeFormat("es-MX", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "America/Mexico_City",
});

function channelLabel(channel: CompetitionEmailHistoryItem["channel"]) {
  return channel === "manual" ? "Manual" : "Resend";
}

function statusLabel(status: CompetitionEmailHistoryItem["status"]) {
  if (status === "partial") return "Parcial";
  if (status === "simulated") return "Simulado";
  return "Enviado";
}

export function CompetitionEmailHistory({
  sends,
  loadDetail,
}: {
  sends: CompetitionEmailHistoryItem[];
  loadDetail: (
    sendId: number,
  ) => Promise<
    | { ok: true; send: CompetitionEmailHistoryDetail }
    | { ok: false; message: string }
  >;
}) {
  const [openId, setOpenId] = React.useState<number | null>(null);
  const [detail, setDetail] =
    React.useState<CompetitionEmailHistoryDetail | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  const openSend = (sendId: number) => {
    setOpenId(sendId);
    setDetail(null);
    setError(null);
    setLoading(true);
    void loadDetail(sendId).then((result) => {
      setLoading(false);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setDetail(result.send);
    });
  };

  if (sends.length === 0) {
    return (
      <div className="space-y-2">
        <h4 className="text-sm font-semibold">Historial de envíos</h4>
        <p className="text-muted-foreground text-xs leading-5">
          Aún no hay envíos registrados para este correo.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <h4 className="text-sm font-semibold">Historial de envíos</h4>
      <ul className="divide-y rounded-md border">
        {sends.map((send) => (
          <li
            key={send.id}
            className="flex flex-wrap items-start justify-between gap-3 p-3"
          >
            <div className="min-w-0 space-y-1">
              <p className="text-sm font-medium">{send.subject}</p>
              <p className="text-muted-foreground text-xs">
                {dateTimeFormat.format(new Date(send.sentAt))}
                {send.sentByName ? ` · ${send.sentByName}` : ""}
                {` · ${send.recipientCount} de ${send.attemptedCount} destinatarios`}
              </p>
              <div className="flex flex-wrap gap-1">
                <Badge variant="secondary">{channelLabel(send.channel)}</Badge>
                <Badge
                  variant={send.status === "partial" ? "destructive" : "outline"}
                >
                  {statusLabel(send.status)}
                </Badge>
              </div>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => openSend(send.id)}
            >
              Ver envío
            </Button>
          </li>
        ))}
      </ul>

      <Dialog
        open={openId != null}
        onOpenChange={(open) => {
          if (!open) {
            setOpenId(null);
            setDetail(null);
            setError(null);
          }
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{detail?.subject ?? "Envío"}</DialogTitle>
            <DialogDescription>
              {detail
                ? `${dateTimeFormat.format(new Date(detail.sentAt))}${
                    detail.sentByName ? ` · ${detail.sentByName}` : ""
                  }`
                : "Copia del correo y destinatarios de este envío."}
            </DialogDescription>
          </DialogHeader>
          {loading ? (
            <p className="text-muted-foreground text-sm">Cargando envío…</p>
          ) : error ? (
            <p className="text-destructive text-sm">{error}</p>
          ) : detail ? (
            <div className="space-y-4">
              {detail.replyTo ? (
                <p className="text-muted-foreground text-xs">
                  Responder a: {detail.replyTo}
                </p>
              ) : null}
              <iframe
                title={`Correo enviado: ${detail.subject}`}
                srcDoc={detail.html}
                sandbox=""
                className="h-[420px] w-full rounded-md border bg-white"
              />
              <div className="space-y-2">
                <p className="text-sm font-medium">
                  Destinatarios ({detail.recipients.length})
                </p>
                <ul className="max-h-48 space-y-1 overflow-y-auto text-sm">
                  {detail.recipients.map((recipient) => (
                    <li
                      key={`${recipient.email}-${recipient.status}`}
                      className="flex flex-wrap items-baseline justify-between gap-2"
                    >
                      <span>
                        {recipient.name}{" "}
                        <span className="text-muted-foreground">
                          {recipient.email}
                        </span>
                      </span>
                      {recipient.status === "failed" ? (
                        <Badge variant="destructive">No enviado</Badge>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

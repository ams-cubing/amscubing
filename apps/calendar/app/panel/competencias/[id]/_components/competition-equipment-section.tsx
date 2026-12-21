import { FileDown, PackageCheck, Wrench } from "lucide-react";

import { todayInMexico } from "@workspace/db/equipment";
import {
  EQUIPMENT_REQUEST_STATUS_LABELS,
  formatEquipmentDateTime,
  type EquipmentRequestStatus,
} from "@workspace/db/equipment-labels";
import { Status, StatusLabel } from "@workspace/ui/components/status";
import { Button } from "@workspace/ui/components/button";

import { getWebUrl } from "@/lib/urls";

import { getCompetitionEquipment } from "../_lib/equipment-queries";
import { CancelRequestForm } from "./cancel-request-form";

const REQUEST_TONE: Record<
  EquipmentRequestStatus,
  "default" | "success" | "warning"
> = {
  draft: "default",
  submitted: "warning",
  fulfilled: "success",
  cancelled: "default",
};

export async function CompetitionEquipmentSection({
  competitionId,
}: {
  competitionId: number;
}) {
  const sheet = await getCompetitionEquipment(competitionId);
  if (!sheet) return null;
  const { request, confirmation } = sheet;
  const ended = sheet.competition.endDate < todayInMexico();
  const canConfirm =
    !ended &&
    request &&
    (request.status === "submitted" || request.status === "fulfilled");
  const webUrl = getWebUrl();

  return (
    <section className="bg-card space-y-4 rounded-lg border p-4 shadow-sm md:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-semibold">
            <Wrench className="size-4" />
            Equipo
          </h2>
          <p className="text-muted-foreground mt-1 text-xs">
            Los organizadores piden el equipo desde la tarjeta «Confirmación de
            equipo de competencia» del tablero y el delegado confirma lo que
            llevará.
          </p>
        </div>
        {request ? (
          <Status variant={REQUEST_TONE[request.status]}>
            <StatusLabel>
              {EQUIPMENT_REQUEST_STATUS_LABELS[request.status]}
            </StatusLabel>
          </Status>
        ) : null}
      </div>

      {request ? (
        <div className="space-y-1 text-sm">
          <p className="font-medium">{request.summary || "Sin renglones"}</p>
          {request.notes ? (
            <p className="text-muted-foreground whitespace-pre-line rounded-md bg-muted/50 p-3 text-xs">
              {request.notes}
            </p>
          ) : null}
          <p className="text-muted-foreground text-xs">
            {request.requestedBy ? `${request.requestedBy.name} · ` : null}
            {request.submittedAt
              ? `Enviada ${formatEquipmentDateTime(request.submittedAt)}`
              : `Actualizada ${formatEquipmentDateTime(request.updatedAt)}`}
          </p>
        </div>
      ) : (
        <p className="text-muted-foreground text-sm">
          Los organizadores aún no han solicitado equipo.
        </p>
      )}

      {ended && !confirmation && request ? (
        <p className="text-muted-foreground rounded-md border border-dashed p-3 text-sm">
          La competencia ya terminó; ya no se puede confirmar equipo ni generar
          la ficha.
        </p>
      ) : null}

      {confirmation ? (
        <div className="space-y-2">
          <p className="text-muted-foreground text-xs">
            Confirmado
            {confirmation.confirmedBy
              ? ` por ${confirmation.confirmedBy.name}`
              : null}
            {confirmation.confirmedAt
              ? ` · ${formatEquipmentDateTime(confirmation.confirmedAt)}`
              : null}
            {ended ? null : " · reservado hasta que termine la competencia"}
          </p>
          <ul className="divide-y rounded-lg border text-sm">
            {confirmation.lines.map((line) => (
              <li
                key={line.id}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
              >
                <span>
                  {line.typeName}{" "}
                  {line.sku ? (
                    <a
                      href={`${webUrl}/admin/equipo/${encodeURIComponent(line.sku)}`}
                      className="font-mono text-xs hover:underline"
                    >
                      {line.sku}
                    </a>
                  ) : (
                    <span className="text-muted-foreground font-mono text-xs">
                      × {line.quantity}
                    </span>
                  )}
                </span>
                <span className="text-muted-foreground text-xs">
                  Lo lleva {line.guardian.name}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        {canConfirm ? (
          <Button asChild size="sm">
            <a href={`${webUrl}/admin/equipo/solicitudes/${request.id}`}>
              <PackageCheck className="size-4" />
              {confirmation ? "Editar confirmación" : "Confirmar equipo"}
            </a>
          </Button>
        ) : null}
        {confirmation ? (
          <Button asChild variant="outline" size="sm">
            <a
              href={`/panel/competencias/${competitionId}/equipo/ficha`}
              target="_blank"
              rel="noreferrer"
            >
              <FileDown className="size-4" />
              Descargar ficha (PDF)
            </a>
          </Button>
        ) : null}
        {request && request.status !== "cancelled" && !ended ? (
          <CancelRequestForm requestId={request.id} />
        ) : null}
      </div>
    </section>
  );
}

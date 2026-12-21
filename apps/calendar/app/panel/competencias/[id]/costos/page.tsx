import type { Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink, FileDown } from "lucide-react";

import { db } from "@workspace/db";
import {
  BOARDS_TOOLS_DENIED_MESSAGE,
  competitionHasBoardsToolsBeta,
} from "@workspace/db/beta-features";
import { ensureCompetitionBudget } from "@workspace/db/budget";
import { formatEquipmentDateTime } from "@workspace/db/equipment-labels";
import type { CompetitionBudget } from "@workspace/db/schema";
import { getSettlementForCompetition } from "@workspace/db/capital";
import { AMS_SETTLEMENT_STATUS_LABELS } from "@workspace/db/capital-labels";
import { getWebUrl } from "@workspace/auth/urls";
import {
  BUDGET_LINE_KIND_LABELS,
  BUDGET_RECEIPT_STATUS_LABELS,
  BUDGET_STATUS_LABELS,
  BUDGET_STATUS_TONES,
  formatMxnCents,
  formatUsdCents,
} from "@workspace/db/budget-labels";
import { competitionBudgetSummaryTableHtml } from "@workspace/email";
import { Status, StatusLabel } from "@workspace/ui/components/status";
import {
  Timeline,
  TimelineConnector,
  TimelineContent,
  TimelineDot,
  TimelineHeader,
  TimelineItem,
  TimelineTime,
  TimelineTitle,
} from "@workspace/ui/components/timeline";
import { Button } from "@workspace/ui/components/button";
import { ActionForm } from "@workspace/ui/components/action-form";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { Textarea } from "@workspace/ui/components/textarea";

import { requireDelegate } from "@/lib/session";

import {
  decideBudgetStageAction,
  reopenClosedBudgetAction,
  setBudgetDriveUrlsAction,
} from "../_actions/budget-actions";
import { getCompetitionWithRelations } from "../_lib/queries";

import { BudgetSummaryExport } from "./budget-summary-export";

type Params = Promise<{ id: string }>;

export default async function CompetitionBudgetPage({
  params,
}: {
  params: Params;
}) {
  const auth = await requireDelegate();
  if (!auth.ok) {
    notFound();
  }

  const { id } = await params;
  const competitionId = Number(id);
  if (!Number.isInteger(competitionId) || competitionId <= 0) {
    notFound();
  }

  const competition = await getCompetitionWithRelations(competitionId);
  if (!competition) notFound();

  if (!(await competitionHasBoardsToolsBeta(db, competition.boardId))) {
    return (
      <div>
        <div className="mx-auto max-w-2xl space-y-3">
          <h1 className="text-xl font-bold">Costos (beta)</h1>
          <p className="text-muted-foreground text-sm">
            {BOARDS_TOOLS_DENIED_MESSAGE}
          </p>
          <Button asChild variant="outline" size="sm">
            <Link prefetch={false} href={"/panel" as Route}>
              Volver al panel
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  const [sheet, capitalSettlements] = await Promise.all([
    ensureCompetitionBudget(db, competitionId),
    getSettlementForCompetition(db, competitionId),
  ]);
  const webUrl = getWebUrl();
  const budgetSummaryHtml =
    sheet.lines.length > 0
      ? competitionBudgetSummaryTableHtml({
          lines: sheet.lines.map((line) => ({
            kind: line.kind,
            label: line.label,
            expectedCents: line.expectedCents,
            actualCents: line.actualCents,
          })),
          summary: {
            actualIncomeCents: sheet.summary.actualIncomeCents,
            actualExpenseCents: sheet.summary.actualExpenseCents,
            actualNetCents: sheet.summary.actualNetCents,
          },
          mxnPerUsd: sheet.wcaDuesEstimate.mxnPerUsd,
        })
      : null;

  return (
    <div>
      <div className="mx-auto max-w-4xl space-y-6 md:space-y-8">
        <div className="space-y-3">
          <Button asChild variant="ghost" size="sm" className="-ml-2">
            <Link
              prefetch={false}
              href={`/panel/competencias/${competitionId}` as Route}
            >
              <ArrowLeft className="size-4" />
              Volver a la competencia
            </Link>
          </Button>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="text-xl font-bold md:text-2xl">
                Costos —{" "}
                {competition.name?.trim() || competition.city}
              </h1>
              <p className="text-muted-foreground mt-1 text-sm">
                Aprueba el presupuesto y las entregas. Los comprobantes viven
                en Drive.
              </p>
            </div>
            <Status variant={BUDGET_STATUS_TONES[sheet.budget.status]}>
              <StatusLabel>
                {BUDGET_STATUS_LABELS[sheet.budget.status]}
              </StatusLabel>
            </Status>
          </div>
        </div>

        <section className="bg-card space-y-4 rounded-lg border p-4 shadow-sm md:p-5">
          <h2 className="font-semibold">Enlaces de Drive</h2>
          <ActionForm
            action={setBudgetDriveUrlsAction}
            className="space-y-3"
          >
            <input type="hidden" name="competitionId" value={competitionId} />
            <div className="space-y-1">
              <Label htmlFor="receiptsDriveUrl">
                Carpeta de comprobantes (obligatoria para aprobar el plan)
              </Label>
              <Input
                id="receiptsDriveUrl"
                name="receiptsDriveUrl"
                defaultValue={sheet.budget.receiptsDriveUrl ?? ""}
                placeholder="https://drive.google.com/..."
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="spreadsheetUrl">
                Excel de costos (respaldo, opcional)
              </Label>
              <Input
                id="spreadsheetUrl"
                name="spreadsheetUrl"
                defaultValue={sheet.budget.spreadsheetUrl ?? ""}
                placeholder="https://docs.google.com/spreadsheets/..."
              />
            </div>
            <Button type="submit" size="sm">
              Guardar enlaces
            </Button>
          </ActionForm>
          <div className="flex flex-wrap gap-2">
            {sheet.budget.receiptsDriveUrl ? (
              <Button asChild variant="outline" size="sm">
                <a
                  href={sheet.budget.receiptsDriveUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  Abrir comprobantes
                  <ExternalLink className="size-3.5" />
                </a>
              </Button>
            ) : null}
            {sheet.budget.spreadsheetUrl ? (
              <Button asChild variant="outline" size="sm">
                <a
                  href={sheet.budget.spreadsheetUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  Abrir Excel
                  <ExternalLink className="size-3.5" />
                </a>
              </Button>
            ) : null}
            {sheet.budget.status === "closed" ? (
              <Button asChild variant="outline" size="sm">
                <a
                  href={`/panel/competencias/${competitionId}/costos/resumen`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <FileDown className="size-4" />
                  Descargar resumen PDF
                </a>
              </Button>
            ) : null}
          </div>
        </section>

        <section className="bg-card space-y-3 rounded-lg border p-4 shadow-sm md:p-5">
          <h2 className="font-semibold">Resumen</h2>
          <div className="grid gap-2 text-sm sm:grid-cols-2">
            <p>
              Cuota propuesta:{" "}
              {formatMxnCents(sheet.budget.proposedRegistrationFeeCents)}
            </p>
            <p>Competidores esperados: {sheet.budget.expectedCompetitorCount}</p>
            <p>
              Ingresos inscripción:{" "}
              {sheet.budget.registrationRevenueCents != null
                ? formatMxnCents(sheet.budget.registrationRevenueCents)
                : "—"}
            </p>
            {sheet.budget.hadOnTheSpotRegistrations != null ? (
              <p className="sm:col-span-2">
                Inscripciones en el lugar:{" "}
                {sheet.budget.hadOnTheSpotRegistrations
                  ? `${sheet.budget.onTheSpotCompetitorCount ?? "—"} · ${
                      sheet.budget.onTheSpotRevenueCents != null
                        ? formatMxnCents(sheet.budget.onTheSpotRevenueCents)
                        : "—"
                    }`
                  : "no hubo"}
              </p>
            ) : sheet.budget.onTheSpotRegistration ? (
              <p className="sm:col-span-2">
                La WCA permitió inscripciones en el lugar. El informe final
                captura cuántas hubo.
              </p>
            ) : null}
            <p>
              Neto esperado: {formatMxnCents(sheet.summary.expectedNetCents)}
            </p>
            <p>Neto real: {formatMxnCents(sheet.summary.actualNetCents)}</p>
            {sheet.budget.remanenteNote ? (
              <p className="sm:col-span-2">
                Remanente (organizadores): {sheet.budget.remanenteNote}
              </p>
            ) : null}
          </div>
        </section>

        {budgetSummaryHtml ? (
          <section className="bg-card space-y-3 rounded-lg border p-4 shadow-sm md:p-5">
            <div className="space-y-1">
              <h2 className="font-semibold">Resumen de gastos</h2>
              <p className="text-muted-foreground text-sm">
                {sheet.budget.status === "closed"
                  ? "Misma tabla que se inserta en el Correo Final. Copia o descarga la imagen para usarla fuera de la app."
                  : "Vista previa de la tabla del Correo Final (se publica al cerrar el informe). Copia o descarga la imagen para usarla fuera de la app."}
              </p>
            </div>
            <BudgetSummaryExport
              html={budgetSummaryHtml}
              filenameBase={`resumen-gastos-${competition.name?.trim() || competition.city || competitionId}`}
            />
          </section>
        ) : null}

        <section className="bg-card space-y-3 rounded-lg border p-4 shadow-sm md:p-5">
          <h2 className="font-semibold">Renglones</h2>
          <ul className="divide-y rounded-lg border text-sm">
            {sheet.lines.map((line) => (
              <li
                key={line.id}
                className="flex flex-wrap items-start justify-between gap-2 px-3 py-2"
              >
                <div>
                  <p className="font-medium">
                    {line.label}{" "}
                    <span className="text-muted-foreground font-normal">
                      ({BUDGET_LINE_KIND_LABELS[line.kind]})
                    </span>
                  </p>
                  <p className="text-muted-foreground text-xs">
                    Esperado {formatMxnCents(line.expectedCents)}
                    {line.actualCents != null
                      ? ` · Real ${formatMxnCents(line.actualCents)}`
                      : null}
                    {line.kind === "expense"
                      ? ` · ${BUDGET_RECEIPT_STATUS_LABELS[line.receiptStatus]}`
                      : null}
                  </p>
                  {line.category === "cuota_wca" ? (
                    <p className="text-muted-foreground text-xs">
                      {formatUsdCents(sheet.wcaDuesEstimate.actualUsdCents)} USD
                      · est.{" "}
                      {formatMxnCents(
                        sheet.wcaDuesEstimate.actualEstimatedMxnCents,
                      )}{" "}
                      @ {sheet.wcaDuesEstimate.mxnPerUsd.toFixed(2)} MXN/USD
                      {sheet.budget.wcaDuesOverrideActualCents != null
                        ? " · real capturado en MXN"
                        : ""}
                    </p>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </section>

        <ReviewHistory budget={sheet.budget} />

        <section className="bg-card space-y-4 rounded-lg border p-4 shadow-sm md:p-5">
          <h2 className="font-semibold">Decisiones de etapa</h2>

          {sheet.budget.status === "plan_submitted" ? (
            <div className="space-y-4">
              <ActionForm action={decideBudgetStageAction}>
                <input
                  type="hidden"
                  name="competitionId"
                  value={competitionId}
                />
                <input type="hidden" name="stage" value="plan" />
                <input type="hidden" name="decision" value="approved" />
                <Button type="submit" size="sm">
                  Aprobar presupuesto
                </Button>
              </ActionForm>
              <ActionForm
                action={decideBudgetStageAction}
                className="space-y-3 rounded-md border border-dashed p-3"
              >
                <input
                  type="hidden"
                  name="competitionId"
                  value={competitionId}
                />
                <input type="hidden" name="stage" value="plan" />
                <input type="hidden" name="decision" value="rejected" />
                <div className="space-y-1">
                  <Label htmlFor="reviewNote-plan">
                    Motivo al devolver (obligatorio)
                  </Label>
                  <Textarea
                    id="reviewNote-plan"
                    name="reviewNote"
                    required
                    rows={3}
                    placeholder="Qué debe corregir el organizador…"
                  />
                </div>
                <Button type="submit" size="sm" variant="outline">
                  Devolver
                </Button>
              </ActionForm>
            </div>
          ) : null}

          {sheet.budget.status === "mid_submitted" ? (
            <div className="space-y-4">
              <ActionForm action={decideBudgetStageAction}>
                <input
                  type="hidden"
                  name="competitionId"
                  value={competitionId}
                />
                <input type="hidden" name="stage" value="mid" />
                <input type="hidden" name="decision" value="approved" />
                <Button type="submit" size="sm">
                  Aprobar primer avance
                </Button>
              </ActionForm>
              <ActionForm
                action={decideBudgetStageAction}
                className="space-y-3 rounded-md border border-dashed p-3"
              >
                <input
                  type="hidden"
                  name="competitionId"
                  value={competitionId}
                />
                <input type="hidden" name="stage" value="mid" />
                <input type="hidden" name="decision" value="rejected" />
                <div className="space-y-1">
                  <Label htmlFor="reviewNote-mid">
                    Motivo al devolver (obligatorio)
                  </Label>
                  <Textarea
                    id="reviewNote-mid"
                    name="reviewNote"
                    required
                    rows={3}
                    placeholder="Qué debe corregir el organizador…"
                  />
                </div>
                <Button type="submit" size="sm" variant="outline">
                  Devolver
                </Button>
              </ActionForm>
            </div>
          ) : null}

          {sheet.budget.status === "final_submitted" ? (
            <div className="space-y-4">
              <ActionForm
                action={decideBudgetStageAction}
                className="space-y-3"
              >
                <input
                  type="hidden"
                  name="competitionId"
                  value={competitionId}
                />
                <input type="hidden" name="stage" value="final" />
                <input type="hidden" name="decision" value="approved" />
                <div className="space-y-1">
                  <Label htmlFor="remanenteDecision">
                    Decisión sobre el remanente (opcional)
                  </Label>
                  <Textarea
                    id="remanenteDecision"
                    name="remanenteDecision"
                    defaultValue={sheet.budget.remanenteDecision ?? ""}
                    rows={3}
                  />
                </div>
                <Button type="submit" size="sm">
                  Cerrar informe final
                </Button>
              </ActionForm>
              <ActionForm
                action={decideBudgetStageAction}
                className="space-y-3 rounded-md border border-dashed p-3"
              >
                <input
                  type="hidden"
                  name="competitionId"
                  value={competitionId}
                />
                <input type="hidden" name="stage" value="final" />
                <input type="hidden" name="decision" value="rejected" />
                <div className="space-y-1">
                  <Label htmlFor="reviewNote-final">
                    Motivo al devolver (obligatorio)
                  </Label>
                  <Textarea
                    id="reviewNote-final"
                    name="reviewNote"
                    required
                    rows={3}
                    placeholder="Qué debe corregir el organizador…"
                  />
                </div>
                <Button type="submit" size="sm" variant="outline">
                  Devolver
                </Button>
              </ActionForm>
            </div>
          ) : null}

          {sheet.budget.status === "closed" ? (
            <ActionForm
              action={reopenClosedBudgetAction}
              className="space-y-3 rounded-md border border-dashed p-3"
            >
              <input
                type="hidden"
                name="competitionId"
                value={competitionId}
              />
              <div className="space-y-1">
                <Label htmlFor="reviewNote-reopen">
                  Motivo para reabrir el informe final (obligatorio)
                </Label>
                <Textarea
                  id="reviewNote-reopen"
                  name="reviewNote"
                  required
                  rows={3}
                  placeholder="Ej. Reembolso WCA aprobado…"
                />
                {capitalSettlements.length > 0 ? (
                  <p className="text-muted-foreground text-xs">
                    Esta competencia ya tiene liquidación en Capital AMS; si
                    cambian los totales, actualízala ahí al volver a cerrar.
                  </p>
                ) : null}
              </div>
              <Button type="submit" size="sm" variant="outline">
                Reabrir informe final
              </Button>
            </ActionForm>
          ) : null}

          {sheet.budget.status !== "plan_submitted" &&
          sheet.budget.status !== "mid_submitted" &&
          sheet.budget.status !== "final_submitted" &&
          sheet.budget.status !== "closed" ? (
            <p className="text-muted-foreground text-sm">
              No hay etapas pendientes de tu lado ahora.
            </p>
          ) : null}
        </section>

        {capitalSettlements.length > 0 ? (
          <section className="bg-card space-y-3 rounded-lg border p-4 shadow-sm md:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold">Liquidación Capital AMS</h2>
              <a
                href={`${webUrl}/admin/capital/competencias`}
                className="text-primary inline-flex items-center gap-1 text-xs font-medium hover:underline"
              >
                Ver en Capital AMS
                <ExternalLink className="size-3.5" />
              </a>
            </div>
            <div className="space-y-2">
              {capitalSettlements.map((s) => (
                <div
                  key={s.id}
                  className="bg-muted/30 flex flex-wrap items-center justify-between gap-3 rounded-md border px-3 py-2 text-sm"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">
                        {s.date ?? "Sin fecha"}
                      </span>
                      <Status>
                        <StatusLabel>
                          {AMS_SETTLEMENT_STATUS_LABELS[s.status]}
                        </StatusLabel>
                      </Status>
                      {s.isExpiredRemanente ? (
                        <Status variant="error">
                          <StatusLabel>Remanente vencido</StatusLabel>
                        </Status>
                      ) : null}
                    </div>
                    <p className="text-muted-foreground text-xs">
                      Resguardo AMS:{" "}
                      <span className="text-foreground font-medium">
                        {s.amsReserveCents !== null
                          ? formatMxnCents(s.amsReserveCents)
                          : "—"}
                      </span>
                      {" · "}Remanente:{" "}
                      <span className="text-foreground font-medium">
                        {s.remanenteCents !== null
                          ? formatMxnCents(s.remanenteCents)
                          : "—"}
                      </span>
                      {s.holderName ? ` · Delegado: ${s.holderName}` : ""}
                      {s.remanenteExpiresOn
                        ? ` · Vence: ${s.remanenteExpiresOn}`
                        : ""}
                    </p>
                    {s.notes ? (
                      <p className="text-muted-foreground text-xs">{s.notes}</p>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}

function ReviewHistory({ budget }: { budget: CompetitionBudget }) {
  const stages = [
    { status: "plan_submitted", at: budget.planSubmittedAt },
    { status: "plan_approved", at: budget.planApprovedAt },
    { status: "mid_submitted", at: budget.midSubmittedAt },
    { status: "mid_approved", at: budget.midApprovedAt },
    { status: "final_submitted", at: budget.finalSubmittedAt },
    { status: "closed", at: budget.closedAt },
  ] as const;
  const reached = stages.filter((stage) => stage.at != null).length;

  return (
    <section className="bg-card space-y-4 rounded-lg border p-4 shadow-sm md:p-5">
      <h2 className="font-semibold">Historial de revisión</h2>
      <Timeline activeIndex={reached} className="gap-0">
        {stages.map((stage) => (
          <TimelineItem key={stage.status} className="pb-4">
            <TimelineDot />
            <TimelineConnector />
            <TimelineContent>
              <TimelineHeader className="gap-0.5">
                <TimelineTitle className="text-sm">
                  {BUDGET_STATUS_LABELS[stage.status]}
                </TimelineTitle>
                {stage.at ? (
                  <TimelineTime dateTime={stage.at.toISOString()}>
                    {formatEquipmentDateTime(stage.at)}
                  </TimelineTime>
                ) : (
                  <span className="text-muted-foreground text-xs">
                    Pendiente
                  </span>
                )}
              </TimelineHeader>
            </TimelineContent>
          </TimelineItem>
        ))}
      </Timeline>
    </section>
  );
}

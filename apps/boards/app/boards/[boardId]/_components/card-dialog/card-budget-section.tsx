"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  ChevronDown,
  ExternalLink,
  FileDown,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

import type { WcaDuesEstimate } from "@workspace/db/budget";
import {
  BUDGET_LINE_CATEGORY_LABELS,
  BUDGET_RECEIPT_STATUS_LABELS,
  BUDGET_STATUS_LABELS,
  formatMxnCents,
  formatMxnInput,
  formatUsdCents,
  parseMxnToCents,
  resolveLineTotalCents,
  type BudgetLineCategory,
  type BudgetReceiptStatus,
} from "@workspace/db/budget-labels";
import { BUDGET_FALLBACK_TUTORIAL } from "@workspace/db/data/ams-board-template";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import { Checkbox } from "@workspace/ui/components/checkbox";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { Textarea } from "@workspace/ui/components/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select";
import { cn } from "@workspace/ui/lib/utils";

import { getCalendarUrl } from "@/lib/urls";

import {
  estimateRegistrationRevenueFromWca,
  loadBudgetCard,
  loadBudgetEquipmentOptions,
  registerBudgetEquipmentFromCard,
  saveBudgetActualsFromCard,
  saveBudgetPlanFromCard,
  setBudgetUsesStripeFromCard,
  setBudgetWaiveDuesFromCard,
  setBudgetWcaDuesOverrideFromCard,
  type BudgetCardData,
  type BudgetEquipmentOptions,
} from "../../_actions/budget-actions";
import type { BudgetCardMode } from "../../_lib/budget-cards";
import type { BoardDetail } from "../../_lib/types";
import { CardBudgetRemanentes } from "./card-budget-remanentes";
import { CardFallbackLinks } from "./card-fallback-links";
import { MoneyInput } from "./money-input";

type PlanLineDraft = {
  id?: number;
  kind: "expense" | "income";
  category: BudgetLineCategory;
  label: string;
  expected: string;
  quantity: string;
  unit: string;
  notes: string;
  detailsOpen: boolean;
  isSystem: boolean;
  fromSponsor: boolean;
  fromEquipment: boolean;
};

type ActualLineDraft = {
  id: number;
  label: string;
  kind: "expense" | "income";
  category: BudgetLineCategory;
  isSystem: boolean;
  fromEquipment: boolean;
  expectedCents: number;
  /** Added by organizers during an actuals stage: label can be fixed. */
  labelEditable: boolean;
  actual: string;
  quantity: string;
  unit: string;
  receiptStatus: BudgetReceiptStatus;
  receiptMissingReason: string;
  notes: string;
  detailsOpen: boolean;
};

type NewActualLineDraft = {
  key: number;
  kind: "expense" | "income";
  label: string;
  actual: string;
  receiptStatus: BudgetReceiptStatus;
  receiptMissingReason: string;
};

function parseOptionalQuantity(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const value = Number(trimmed);
  if (!Number.isInteger(value) || value < 0) return null;
  return value;
}

function totalFromQtyUnit(
  quantityRaw: string,
  unitRaw: string,
  fallbackRaw: string,
): { cents: number | null; drivenByQty: boolean } {
  const quantity = parseOptionalQuantity(quantityRaw);
  const unitCents = unitRaw.trim() ? parseMxnToCents(unitRaw) : null;
  if (quantity != null && quantity > 0 && unitCents != null) {
    return {
      cents: resolveLineTotalCents({
        quantity,
        unitCents,
        fallbackCents: 0,
      }),
      drivenByQty: true,
    };
  }
  return { cents: parseMxnToCents(fallbackRaw || "0"), drivenByQty: false };
}

function formatWcaDuesHint(
  estimate: WcaDuesEstimate,
  stage: "plan" | "actual",
) {
  const usd =
    stage === "plan" ? estimate.planUsdCents : estimate.actualUsdCents;
  const mxn =
    stage === "plan"
      ? estimate.planEstimatedMxnCents
      : estimate.actualEstimatedMxnCents;
  const rateNote =
    estimate.rateSource === "fallback"
      ? "tipo de cambio aprox."
      : estimate.rateDate
        ? `tipo ${estimate.rateDate}`
        : "tipo de cambio";
  return `${formatUsdCents(usd)} USD · est. ${formatMxnCents(mxn)} @ ${estimate.mxnPerUsd.toFixed(2)} MXN/USD (${rateNote})`;
}

function WaiveDuesControls({
  boardId,
  cardId,
  waiveWcaDues,
  waiveAmsDues,
  pending,
  startTransition,
  onApplied,
}: {
  boardId: number;
  cardId: number;
  waiveWcaDues: boolean;
  waiveAmsDues: boolean;
  pending: boolean;
  startTransition: (fn: () => void) => void;
  onApplied: (data: BudgetCardData | null) => void;
}) {
  return (
    <div className="space-y-2">
      <p className="text-muted-foreground text-xs font-medium">
        Condonación (solo delegados)
      </p>
      <div className="flex items-start gap-2">
        <Checkbox
          id={`budget-waive-wca-${cardId}`}
          checked={waiveWcaDues}
          disabled={pending}
          onCheckedChange={(checked) => {
            startTransition(async () => {
              const result = await setBudgetWaiveDuesFromCard({
                boardId,
                cardId,
                waiveWcaDues: checked === true,
              });
              if (result.ok) {
                onApplied(result.data);
                toast.success(result.message);
              } else {
                toast.error(result.message);
              }
            });
          }}
        />
        <Label htmlFor={`budget-waive-wca-${cardId}`}>
          Condonar cuota WCA
        </Label>
      </div>
      <div className="flex items-start gap-2">
        <Checkbox
          id={`budget-waive-ams-${cardId}`}
          checked={waiveAmsDues}
          disabled={pending}
          onCheckedChange={(checked) => {
            startTransition(async () => {
              const result = await setBudgetWaiveDuesFromCard({
                boardId,
                cardId,
                waiveAmsDues: checked === true,
              });
              if (result.ok) {
                onApplied(result.data);
                toast.success(result.message);
              } else {
                toast.error(result.message);
              }
            });
          }}
        />
        <Label htmlFor={`budget-waive-ams-${cardId}`}>
          Condonar cuota AMS
        </Label>
      </div>
    </div>
  );
}

export function CardBudgetSection({
  board,
  cardId,
  mode,
  readOnly,
  isDelegate = false,
}: {
  board: BoardDetail;
  cardId: number;
  mode: Exclude<BudgetCardMode, "sponsors">;
  readOnly?: boolean;
  isDelegate?: boolean;
}) {
  const [data, setData] = React.useState<BudgetCardData | null>();
  const [fee, setFee] = React.useState("");
  const [competitors, setCompetitors] = React.useState("");
  const [planLines, setPlanLines] = React.useState<PlanLineDraft[]>([]);
  const [actualLines, setActualLines] = React.useState<ActualLineDraft[]>([]);
  const [newLines, setNewLines] = React.useState<NewActualLineDraft[]>([]);
  const newLineKey = React.useRef(0);
  const [equipmentOpen, setEquipmentOpen] = React.useState(false);
  const [revenue, setRevenue] = React.useState("");
  const [hadOnTheSpot, setHadOnTheSpot] = React.useState(false);
  const [onTheSpotCount, setOnTheSpotCount] = React.useState("");
  const [onTheSpotRevenue, setOnTheSpotRevenue] = React.useState("");
  const [refundedCharges, setRefundedCharges] = React.useState("0");
  const [remanenteNote, setRemanenteNote] = React.useState("");
  const [wcaHint, setWcaHint] = React.useState<string | null>(null);
  const router = useRouter();
  const [pending, startTransition] = React.useTransition();

  const apply = React.useCallback((next: BudgetCardData | null) => {
    setData(next);
    setWcaHint(null);
    if (!next) return;
    setFee(formatMxnInput(next.budget.proposedRegistrationFeeCents));
    setCompetitors(String(next.budget.expectedCompetitorCount));
    setRevenue(
      next.budget.registrationRevenueCents != null
        ? formatMxnInput(next.budget.registrationRevenueCents)
        : "",
    );
    setRefundedCharges(String(next.budget.refundedStripeChargeCount ?? 0));
    setHadOnTheSpot(next.budget.hadOnTheSpotRegistrations === true);
    setOnTheSpotCount(
      next.budget.onTheSpotCompetitorCount != null
        ? String(next.budget.onTheSpotCompetitorCount)
        : "",
    );
    setOnTheSpotRevenue(
      next.budget.onTheSpotRevenueCents != null
        ? formatMxnInput(next.budget.onTheSpotRevenueCents)
        : "",
    );
    setRemanenteNote(next.budget.remanenteNote ?? "");
    setPlanLines(
      next.lines.map((line) => ({
        id: line.id,
        kind: line.kind,
        category: line.category,
        label: line.label,
        expected: formatMxnInput(line.expectedCents),
        quantity:
          line.expectedQuantity != null ? String(line.expectedQuantity) : "",
        unit:
          line.expectedUnitCents != null
            ? formatMxnInput(line.expectedUnitCents)
            : "",
        notes: line.notes ?? "",
        detailsOpen: Boolean(
          line.notes ||
            line.expectedQuantity != null ||
            line.expectedUnitCents != null,
        ),
        isSystem: line.isSystem,
        fromSponsor: line.sponsorId != null,
        fromEquipment: line.equipmentAcquisitionId != null,
      })),
    );
    setActualLines(
      next.lines.map((line) => ({
        id: line.id,
        label: line.label,
        kind: line.kind,
        category: line.category,
        isSystem: line.isSystem,
        fromEquipment: line.equipmentAcquisitionId != null,
        expectedCents: line.expectedCents,
        labelEditable:
          !line.isSystem &&
          line.expectedCents === 0 &&
          line.sponsorId == null &&
          line.equipmentAcquisitionId == null,
        actual:
          line.actualCents != null ? formatMxnInput(line.actualCents) : "",
        quantity:
          line.actualQuantity != null ? String(line.actualQuantity) : "",
        unit:
          line.actualUnitCents != null
            ? formatMxnInput(line.actualUnitCents)
            : "",
        receiptStatus: line.receiptStatus,
        receiptMissingReason: line.receiptMissingReason ?? "",
        notes: line.notes ?? "",
        detailsOpen: Boolean(
          line.notes ||
            line.actualQuantity != null ||
            line.actualUnitCents != null,
        ),
      })),
    );
    setNewLines([]);
  }, []);

  React.useEffect(() => {
    if (!board.competition) return;
    let cancelled = false;
    loadBudgetCard({ boardId: board.id, cardId })
      .then((result) => {
        if (cancelled) return;
        if (result.ok) apply(result.data);
        else {
          setData(null);
          toast.error(result.message);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setData(null);
          toast.error("No se pudo cargar el presupuesto");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [apply, board.competition, board.id, cardId]);

  if (!board.competition) {
    return (
      <section className="space-y-3 border-t pt-4">
        <h3 className="text-sm font-semibold">Presupuesto</h3>
        <p className="text-muted-foreground text-sm">
          Este tablero no está ligado a una competencia.
        </p>
        <CardFallbackLinks links={[BUDGET_FALLBACK_TUTORIAL]} />
      </section>
    );
  }

  if (data === undefined) {
    return (
      <section className="space-y-2 border-t pt-4">
        <h3 className="text-sm font-semibold">Presupuesto</h3>
        <p className="text-muted-foreground text-sm">Cargando…</p>
      </section>
    );
  }

  if (!data) {
    return (
      <section className="space-y-3 border-t pt-4">
        <h3 className="text-sm font-semibold">Presupuesto</h3>
        <p className="text-muted-foreground text-sm">
          No se pudo abrir el presupuesto. Usa el tutorial y el Excel/Drive que
          te asigne el delegado (también en adjuntos si ya están).
        </p>
        <CardFallbackLinks links={[BUDGET_FALLBACK_TUTORIAL]} />
      </section>
    );
  }

  // Once sent, the budget is locked until the delegate returns it.
  const canEditPlan = !readOnly && data.budget.status === "draft";
  const canEditActuals =
    !readOnly &&
    ((mode === "mid" && data.budget.status === "plan_approved") ||
      (mode === "final" && data.budget.status === "mid_approved"));
  const canToggleStripe =
    canEditPlan && !data.budget.usesStripeFromWca;
  const canWaiveDues = isDelegate && !readOnly && data.budget.status !== "closed";
  /** Delegates can set the real WFC invoice amount (MXN) on mid/final cards. */
  const canEditWcaDues =
    isDelegate &&
    !readOnly &&
    data.budget.status !== "closed" &&
    (mode === "mid" || mode === "final");
  const canRegisterEquipment =
    isDelegate && !readOnly && data.budget.status !== "closed";

  function runPlan(submit: boolean) {
    const feeCents = parseMxnToCents(fee);
    const count = Number(competitors);
    if (feeCents == null || !Number.isInteger(count) || count < 0) {
      toast.error("Revisa la cuota y el número de competidores");
      return;
    }
    const lines: {
      id?: number;
      kind: "expense" | "income";
      category: BudgetLineCategory;
      label: string;
      expectedCents: number;
      expectedQuantity?: number | null;
      expectedUnitCents?: number | null;
      notes?: string;
    }[] = [];
    for (const line of planLines) {
      const quantity = line.quantity.trim()
        ? parseOptionalQuantity(line.quantity)
        : null;
      if (line.quantity.trim() && quantity == null) {
        toast.error(`Cantidad inválida en «${line.label}»`);
        return;
      }
      const unitCents = line.unit.trim()
        ? parseMxnToCents(line.unit)
        : null;
      if (line.unit.trim() && unitCents == null) {
        toast.error(`Precio unitario inválido en «${line.label}»`);
        return;
      }
      const { cents: expectedCents } = totalFromQtyUnit(
        line.quantity,
        line.unit,
        line.expected,
      );
      if (expectedCents == null) {
        toast.error(`Monto inválido en «${line.label}»`);
        return;
      }
      lines.push({
        id: line.id,
        kind: line.kind,
        category: line.category,
        label: line.label,
        expectedCents,
        expectedQuantity: quantity,
        expectedUnitCents: unitCents,
        notes: line.notes || undefined,
      });
    }
    startTransition(async () => {
      const result = await saveBudgetPlanFromCard({
        boardId: board.id,
        cardId,
        proposedRegistrationFeeCents: feeCents,
        expectedCompetitorCount: count,
        lines,
        submit,
      });
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      apply(result.data);
      toast.success(result.message);
      if (submit) router.refresh();
    });
  }

  function runActuals(submit: boolean) {
    const revenueCents = parseMxnToCents(revenue);
    if (revenueCents == null) {
      toast.error("Revisa los ingresos de inscripción");
      return;
    }
    const refundedStripeChargeCount = Number(refundedCharges);
    if (
      !Number.isInteger(refundedStripeChargeCount) ||
      refundedStripeChargeCount < 0
    ) {
      toast.error("Revisa los cargos Stripe reembolsados");
      return;
    }
    const lines: {
      id: number;
      label?: string;
      actualCents: number;
      actualQuantity?: number | null;
      actualUnitCents?: number | null;
      receiptStatus: BudgetReceiptStatus;
      receiptMissingReason?: string;
      notes?: string;
    }[] = [];
    for (const line of actualLines) {
      const stripeEditable =
        line.isSystem && line.category === "comision_stripe";
      const wcaEditable =
        isDelegate && line.isSystem && line.category === "cuota_wca";
      const systemEditable = stripeEditable || wcaEditable;
      if (line.isSystem && !systemEditable) continue;
      const quantity = line.quantity.trim()
        ? parseOptionalQuantity(line.quantity)
        : null;
      if (!systemEditable && line.quantity.trim() && quantity == null) {
        toast.error(`Cantidad inválida en «${line.label}»`);
        return;
      }
      const unitCents = line.unit.trim()
        ? parseMxnToCents(line.unit)
        : null;
      if (!systemEditable && line.unit.trim() && unitCents == null) {
        toast.error(`Precio unitario inválido en «${line.label}»`);
        return;
      }
      const { cents: actualCents } = totalFromQtyUnit(
        line.quantity,
        line.unit,
        line.actual || "0",
      );
      if (actualCents == null) {
        toast.error(`Monto inválido en «${line.label}»`);
        return;
      }
      lines.push({
        id: line.id,
        label: line.labelEditable ? line.label : undefined,
        actualCents,
        actualQuantity: systemEditable ? null : quantity,
        actualUnitCents: systemEditable ? null : unitCents,
        receiptStatus: line.receiptStatus,
        receiptMissingReason: line.receiptMissingReason || undefined,
        notes: line.notes || undefined,
      });
    }
    let hadOnTheSpotRegistrations: boolean | undefined;
    let onTheSpotCompetitorCount: number | null | undefined;
    let onTheSpotRevenueCents: number | null | undefined;
    if (mode === "final") {
      hadOnTheSpotRegistrations = hadOnTheSpot;
      if (hadOnTheSpot) {
        const count = Number(onTheSpotCount);
        if (!Number.isInteger(count) || count < 1) {
          toast.error("Revisa el número de inscritos en el lugar");
          return;
        }
        const cents = parseMxnToCents(onTheSpotRevenue);
        if (cents == null) {
          toast.error("Revisa los ingresos de inscripciones en el lugar");
          return;
        }
        onTheSpotCompetitorCount = count;
        onTheSpotRevenueCents = cents;
      } else {
        onTheSpotCompetitorCount = null;
        onTheSpotRevenueCents = null;
      }
    }
    const added: {
      kind: "expense" | "income";
      label: string;
      actualCents: number;
      receiptStatus: BudgetReceiptStatus;
      receiptMissingReason?: string;
    }[] = [];
    for (const line of newLines) {
      if (!line.label.trim()) {
        toast.error("Escribe la etiqueta del nuevo renglón");
        return;
      }
      const actualCents = parseMxnToCents(line.actual || "0");
      if (actualCents == null) {
        toast.error(`Monto inválido en «${line.label}»`);
        return;
      }
      added.push({
        kind: line.kind,
        label: line.label.trim(),
        actualCents,
        receiptStatus: line.kind === "income" ? "pending" : line.receiptStatus,
        receiptMissingReason: line.receiptMissingReason || undefined,
      });
    }
    startTransition(async () => {
      const result = await saveBudgetActualsFromCard({
        boardId: board.id,
        cardId,
        registrationRevenueCents: revenueCents,
        refundedStripeChargeCount,
        remanenteNote: mode === "final" ? remanenteNote : undefined,
        hadOnTheSpotRegistrations,
        onTheSpotCompetitorCount,
        onTheSpotRevenueCents,
        lines,
        newLines: added,
        stage: mode === "final" ? "final" : "mid",
        submit,
      });
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      apply(result.data);
      toast.success(result.message);
      if (submit) router.refresh();
    });
  }

  function addNewLine(kind: "expense" | "income") {
    newLineKey.current += 1;
    const key = newLineKey.current;
    setNewLines((rows) => [
      ...rows,
      {
        key,
        kind,
        label: "",
        actual: "0",
        receiptStatus: "pending",
        receiptMissingReason: "",
      },
    ]);
  }

  const editRowShown = mode === "plan" ? canEditPlan : canEditActuals;
  const equipmentButton = (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={pending}
      aria-expanded={equipmentOpen}
      onClick={() => setEquipmentOpen((open) => !open)}
    >
      <Plus className="size-4" />
      Equipo
    </Button>
  );

  const awaitingStageReview =
    data.budget.status === "plan_submitted" ||
    data.budget.status === "mid_submitted" ||
    data.budget.status === "final_submitted";
  const costsReviewHref = board.competition
    ? `${getCalendarUrl()}/panel/competencias/${board.competition.id}/costos`
    : null;

  return (
    <section className="space-y-4 border-t pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">Presupuesto</h3>
        <Badge variant="outline">
          {BUDGET_STATUS_LABELS[data.budget.status]}
        </Badge>
      </div>

      {awaitingStageReview ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
          <p>Enviado al delegado.</p>
          {isDelegate && costsReviewHref ? (
            <Button asChild size="sm" variant="outline">
              <a href={costsReviewHref} target="_blank" rel="noreferrer">
                Revisar costos
                <ExternalLink className="size-3.5" />
              </a>
            </Button>
          ) : null}
        </div>
      ) : null}

      {data.budget.reviewNote ? (
        <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-950">
          <p className="font-medium">Devuelto por el delegado</p>
          <p className="mt-1 whitespace-pre-wrap text-xs">
            {data.budget.reviewNote}
          </p>
        </div>
      ) : null}

      <div className="text-muted-foreground grid gap-1 text-xs sm:grid-cols-2">
        <p>
          Esperado: {formatMxnCents(data.summary.expectedIncomeCents)} −{" "}
          {formatMxnCents(data.summary.expectedExpenseCents)} ={" "}
          <span className="text-foreground font-medium">
            {formatMxnCents(data.summary.expectedNetCents)}
          </span>
        </p>
        <p>
          Real: {formatMxnCents(data.summary.actualIncomeCents)} −{" "}
          {formatMxnCents(data.summary.actualExpenseCents)} ={" "}
          <span className="text-foreground font-medium">
            {formatMxnCents(data.summary.actualNetCents)}
          </span>
        </p>
        {data.summary.breakEvenCompetitors != null ? (
          <p>
            Punto de equilibrio ≈ {data.summary.breakEvenCompetitors}{" "}
            competidores
          </p>
        ) : null}
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap gap-2">
          {data.budget.spreadsheetUrl ? (
            <Button asChild variant="outline" size="sm">
              <a
                href={data.budget.spreadsheetUrl}
                target="_blank"
                rel="noreferrer"
              >
                Excel de respaldo
                <ExternalLink className="size-3.5" />
              </a>
            </Button>
          ) : null}
          {data.budget.receiptsDriveUrl ? (
            <Button asChild variant="outline" size="sm">
              <a
                href={data.budget.receiptsDriveUrl}
                target="_blank"
                rel="noreferrer"
              >
                Carpeta de comprobantes
                <ExternalLink className="size-3.5" />
              </a>
            </Button>
          ) : (
            <p className="text-muted-foreground text-xs">
              El delegado aún no pegó la carpeta de Drive de comprobantes.
            </p>
          )}
        </div>
        {!data.budget.spreadsheetUrl ? (
          <CardFallbackLinks
            links={[BUDGET_FALLBACK_TUTORIAL]}
            note="Sin Excel pegado aún: usa el tutorial (y el Drive que asigne el delegado) como respaldo:"
          />
        ) : null}
      </div>

      <CardBudgetRemanentes
        boardId={board.id}
        cardId={cardId}
        sheet={data}
        editable={editRowShown && data.budget.status !== "closed"}
        onSheetUpdated={apply}
      />

      {mode === "plan" ? (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="budget-fee">Cuota de inscripción</Label>
              <MoneyInput
                id="budget-fee"
                value={fee}
                onChange={setFee}
                disabled={!canEditPlan || pending}
                aria-label="Cuota de inscripción"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="budget-count">Competidores esperados</Label>
              <Input
                id="budget-count"
                value={competitors}
                onChange={(e) => setCompetitors(e.target.value)}
                disabled={!canEditPlan || pending}
                inputMode="numeric"
              />
            </div>
          </div>

          <div className="space-y-2 rounded-md border p-3">
            <div className="flex items-start gap-2">
              <Checkbox
                id="budget-uses-stripe"
                checked={data.budget.usesStripe}
                disabled={!canToggleStripe || pending}
                onCheckedChange={(checked) => {
                  if (!canToggleStripe) return;
                  startTransition(async () => {
                    const result = await setBudgetUsesStripeFromCard({
                      boardId: board.id,
                      cardId,
                      usesStripe: checked === true,
                    });
                    if (result.ok) {
                      apply(result.data);
                      toast.success(result.message);
                    } else {
                      toast.error(result.message);
                    }
                  });
                }}
              />
              <div className="space-y-0.5">
                <Label htmlFor="budget-uses-stripe" className="font-medium">
                  Usa Stripe / pagos WCA
                </Label>
                <p className="text-muted-foreground text-xs">
                  {data.budget.usesStripeFromWca
                    ? "Según la WCA: la comisión Stripe se calcula automáticamente."
                    : "Actívalo si cobrarán con pagos de la WCA (Stripe). Antes de publicar en la WCA puedes cambiarlo a mano."}
                </p>
              </div>
            </div>
            {canWaiveDues ? (
              <div className="border-t pt-2">
                <WaiveDuesControls
                  boardId={board.id}
                  cardId={cardId}
                  waiveWcaDues={data.budget.waiveWcaDues}
                  waiveAmsDues={data.budget.waiveAmsDues}
                  pending={pending}
                  startTransition={startTransition}
                  onApplied={apply}
                />
              </div>
            ) : null}
          </div>

          <ul className="space-y-2">
            {planLines.map((line, index) => {
              const qtyDriven = totalFromQtyUnit(
                line.quantity,
                line.unit,
                line.expected,
              ).drivenByQty;
              const locked =
                line.isSystem || line.fromSponsor || line.fromEquipment;
              const editable = canEditPlan && !locked;
              return (
              <li
                key={line.id ?? `new-${index}`}
                className="bg-muted/40 space-y-2 rounded-md border p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-medium">
                    {line.label ||
                      BUDGET_LINE_CATEGORY_LABELS[line.category]}
                    {locked ? (
                      <span className="text-muted-foreground ml-2 text-xs">
                        {line.fromEquipment
                          ? "(equipo)"
                          : line.fromSponsor
                            ? "(patrocinio)"
                            : "(automático)"}
                      </span>
                    ) : null}
                  </p>
                  {!locked && canEditPlan ? (
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      disabled={pending}
                      onClick={() =>
                        setPlanLines((rows) =>
                          rows.filter((_, i) => i !== index),
                        )
                      }
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  ) : null}
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <MoneyInput
                    value={
                      qtyDriven
                        ? formatMxnInput(
                            totalFromQtyUnit(
                              line.quantity,
                              line.unit,
                              line.expected,
                            ).cents ?? 0,
                          )
                        : line.expected
                    }
                    onChange={(expected) =>
                      setPlanLines((rows) =>
                        rows.map((row, i) =>
                          i === index
                            ? { ...row, expected, quantity: "", unit: "" }
                            : row,
                        ),
                      )
                    }
                    disabled={
                      !editable || pending || qtyDriven
                    }
                    aria-label="Monto esperado"
                  />
                  {!locked ? (
                    <Input
                      value={line.label}
                      onChange={(e) =>
                        setPlanLines((rows) =>
                          rows.map((row, i) =>
                            i === index
                              ? { ...row, label: e.target.value }
                              : row,
                          ),
                        )
                      }
                      disabled={!canEditPlan || pending}
                      placeholder="Etiqueta"
                    />
                  ) : (
                    <p className="text-muted-foreground self-center text-xs">
                      {line.fromEquipment
                        ? "Registrado en Equipo"
                        : line.fromSponsor
                          ? "Desde Patrocinios"
                          : BUDGET_LINE_CATEGORY_LABELS[line.category]}
                    </p>
                  )}
                </div>
                {line.category === "cuota_wca" && data.wcaDuesEstimate ? (
                  <p className="text-muted-foreground text-xs">
                    {formatWcaDuesHint(data.wcaDuesEstimate, "plan")}
                  </p>
                ) : null}
                {editable ? (
                  <div className="space-y-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-xs"
                      disabled={pending}
                      onClick={() =>
                        setPlanLines((rows) =>
                          rows.map((row, i) =>
                            i === index
                              ? { ...row, detailsOpen: !row.detailsOpen }
                              : row,
                          ),
                        )
                      }
                    >
                      <ChevronDown
                        className={cn(
                          "size-3.5 transition-transform",
                          line.detailsOpen && "rotate-180",
                        )}
                      />
                      Detalles
                    </Button>
                    {line.detailsOpen ? (
                      <div className="grid gap-2 sm:grid-cols-2">
                        <div className="space-y-1 sm:col-span-2">
                          <Label className="text-xs">Comentario</Label>
                          <Textarea
                            value={line.notes}
                            onChange={(e) =>
                              setPlanLines((rows) =>
                                rows.map((row, i) =>
                                  i === index
                                    ? { ...row, notes: e.target.value }
                                    : row,
                                ),
                              )
                            }
                            disabled={pending}
                            rows={2}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs">Cantidad</Label>
                          <Input
                            value={line.quantity}
                            onChange={(e) =>
                              setPlanLines((rows) =>
                                rows.map((row, i) =>
                                  i === index
                                    ? { ...row, quantity: e.target.value }
                                    : row,
                                ),
                              )
                            }
                            disabled={pending}
                            inputMode="numeric"
                            placeholder="ej. 3"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs">Precio unitario</Label>
                          <MoneyInput
                            value={line.unit}
                            onChange={(unit) =>
                              setPlanLines((rows) =>
                                rows.map((row, i) =>
                                  i === index ? { ...row, unit } : row,
                                ),
                              )
                            }
                            disabled={pending}
                            aria-label="Precio unitario esperado"
                          />
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : line.notes ? (
                  <p className="text-muted-foreground text-xs">{line.notes}</p>
                ) : null}
              </li>
              );
            })}
          </ul>

          {canEditPlan ? (
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={pending}
                onClick={() =>
                  setPlanLines((rows) => [
                    ...rows,
                    {
                      kind: "expense",
                      category: "otros",
                      label: "Otro gasto",
                      expected: "0",
                      quantity: "",
                      unit: "",
                      notes: "",
                      detailsOpen: false,
                      isSystem: false,
                      fromSponsor: false,
                      fromEquipment: false,
                    },
                  ])
                }
              >
                <Plus className="size-4" />
                Gasto
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={pending}
                onClick={() =>
                  setPlanLines((rows) => [
                    ...rows,
                    {
                      kind: "income",
                      category: "otros",
                      label: "Otro ingreso",
                      expected: "0",
                      quantity: "",
                      unit: "",
                      notes: "",
                      detailsOpen: false,
                      isSystem: false,
                      fromSponsor: false,
                      fromEquipment: false,
                    },
                  ])
                }
              >
                <Plus className="size-4" />
                Ingreso
              </Button>
              {canRegisterEquipment ? equipmentButton : null}
              <Button
                type="button"
                size="sm"
                disabled={pending}
                onClick={() => runPlan(false)}
              >
                Guardar
              </Button>
              <Button
                type="button"
                size="sm"
                variant="brand"
                disabled={pending}
                onClick={() => runPlan(true)}
              >
                Enviar al delegado
              </Button>
            </div>
          ) : null}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="space-y-2">
            {data.budget.acceptedCompetitorCount != null ||
            data.budget.payingCompetitorCount != null ||
            (mode === "final" &&
              data.budget.participatingCompetitorCount != null) ? (
              <p className="text-muted-foreground text-xs">
                {data.budget.acceptedCompetitorCount != null ? (
                  <>
                    Inscritos aceptados (WCA):{" "}
                    <span className="text-foreground font-medium">
                      {data.budget.acceptedCompetitorCount}
                    </span>
                    {" · "}
                  </>
                ) : null}
                {data.budget.payingCompetitorCount != null ? (
                  <>
                    que pagan:{" "}
                    <span className="text-foreground font-medium">
                      {data.budget.payingCompetitorCount}
                    </span>
                    {mode === "final" &&
                    data.budget.participatingCompetitorCount != null
                      ? " · "
                      : null}
                  </>
                ) : null}
                {mode === "final" &&
                data.budget.participatingCompetitorCount != null ? (
                  <>
                    que participaron:{" "}
                    <span className="text-foreground font-medium">
                      {data.budget.participatingCompetitorCount}
                    </span>
                  </>
                ) : null}
                . Las cuotas WCA/AMS usan{" "}
                {mode === "final" &&
                data.budget.participatingCompetitorCount != null
                  ? "quienes participaron"
                  : "el total de aceptados"}
                .
              </p>
            ) : null}
            <div className="space-y-1">
              <Label htmlFor="budget-revenue">
                Ingresos de inscripción recaudados
              </Label>
              <MoneyInput
                id="budget-revenue"
                value={revenue}
                onChange={(next) => {
                  setRevenue(next);
                  setWcaHint(null);
                }}
                disabled={!canEditActuals || pending}
                aria-label="Ingresos de inscripción recaudados"
              />
            </div>
            {canEditActuals ? (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={pending}
                  onClick={() => {
                    startTransition(async () => {
                      const result = await estimateRegistrationRevenueFromWca({
                        boardId: board.id,
                        cardId,
                      });
                      if (!result.ok) {
                        toast.error(result.message);
                        return;
                      }
                      const { estimate } = result;
                      setRevenue(formatMxnInput(estimate.revenueCents));
                      const feeLabel = formatMxnCents(estimate.feeCents);
                      const feeNote =
                        estimate.feeSource === "wca"
                          ? `cuota WCA ${feeLabel}`
                          : `cuota del presupuesto ${feeLabel}`;
                      const staffNote =
                        estimate.excludedStaff > 0
                          ? ` · excluye ${estimate.excludedStaff} delegado(s)/organizador(es)`
                          : "";
                      setWcaHint(
                        `${estimate.payingCompetitors} de ${estimate.acceptedCompeting} inscritos aceptados × ${feeNote}${staffNote}. Suma a mano donaciones si las hubo.`,
                      );
                      // Reload sheet so paying count / Stripe lines refresh.
                      const sheet = await loadBudgetCard({
                        boardId: board.id,
                        cardId,
                      });
                      if (sheet.ok && sheet.data) {
                        const draftHadOnTheSpot = hadOnTheSpot;
                        const draftOnTheSpotCount = onTheSpotCount;
                        const draftOnTheSpotRevenue = onTheSpotRevenue;
                        apply(sheet.data);
                        setRevenue(formatMxnInput(estimate.revenueCents));
                        setHadOnTheSpot(draftHadOnTheSpot);
                        setOnTheSpotCount(draftOnTheSpotCount);
                        setOnTheSpotRevenue(draftOnTheSpotRevenue);
                        setWcaHint(
                          `${estimate.payingCompetitors} de ${estimate.acceptedCompeting} inscritos aceptados × ${feeNote}${staffNote}. Suma a mano donaciones si las hubo.`,
                        );
                      }
                      toast.success("Ingresos prefijados desde la WCA");
                    });
                  }}
                >
                  <RefreshCw className="size-3.5" />
                  Prefijar desde la WCA
                </Button>
              </div>
            ) : null}
            {wcaHint ? (
              <p className="text-muted-foreground text-xs">{wcaHint}</p>
            ) : canEditActuals ? (
              <p className="text-muted-foreground text-xs">
                Prefija cuota × inscritos que pagan (excl. delegados/organizadores).
                Suma donaciones a mano si hubo. Luego puedes editar el monto.
              </p>
            ) : null}
            {mode === "final" ? (
              <div className="space-y-2 rounded-md border p-3">
                <div className="flex items-start gap-2">
                  <Checkbox
                    id="budget-on-the-spot"
                    checked={hadOnTheSpot}
                    disabled={!canEditActuals || pending}
                    onCheckedChange={(checked) => {
                      const next = checked === true;
                      setHadOnTheSpot(next);
                      if (!next) {
                        setOnTheSpotCount("");
                        setOnTheSpotRevenue("");
                      }
                    }}
                  />
                  <div className="space-y-0.5">
                    <Label htmlFor="budget-on-the-spot" className="font-medium">
                      Hubo inscripciones en el lugar
                    </Label>
                    <p className="text-muted-foreground text-xs">
                      {data.budget.onTheSpotRegistration
                        ? "La WCA permitió inscripción el día de la competencia. Actívalo si alguien se inscribió ahí."
                        : "Actívalo si alguien se inscribió el día de la competencia."}
                    </p>
                  </div>
                </div>
                {hadOnTheSpot ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label htmlFor="budget-on-the-spot-count">
                        Inscritos en el lugar
                      </Label>
                      <Input
                        id="budget-on-the-spot-count"
                        value={onTheSpotCount}
                        onChange={(e) => setOnTheSpotCount(e.target.value)}
                        disabled={!canEditActuals || pending}
                        inputMode="numeric"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="budget-on-the-spot-revenue">
                        Ingresos de inscripciones en el lugar
                      </Label>
                      <MoneyInput
                        id="budget-on-the-spot-revenue"
                        value={onTheSpotRevenue}
                        onChange={setOnTheSpotRevenue}
                        disabled={!canEditActuals || pending}
                        aria-label="Ingresos de inscripciones en el lugar"
                      />
                    </div>
                    <p className="text-muted-foreground text-xs sm:col-span-2">
                      Este monto es el desglose. El total de inscripciones de
                      arriba debe incluirlo; no lo sumes otra vez.
                    </p>
                  </div>
                ) : null}
              </div>
            ) : null}
            {canWaiveDues ? (
              <div className="rounded-md border p-3">
                <WaiveDuesControls
                  boardId={board.id}
                  cardId={cardId}
                  waiveWcaDues={data.budget.waiveWcaDues}
                  waiveAmsDues={data.budget.waiveAmsDues}
                  pending={pending}
                  startTransition={startTransition}
                  onApplied={apply}
                />
              </div>
            ) : null}
            {data.budget.usesStripe ? (
              <div className="space-y-1">
                <Label htmlFor="budget-refunded">
                  Cargos Stripe reembolsados
                </Label>
                <Input
                  id="budget-refunded"
                  value={refundedCharges}
                  onChange={(e) => setRefundedCharges(e.target.value)}
                  disabled={!canEditActuals || pending}
                  inputMode="numeric"
                />
                <p className="text-muted-foreground text-xs">
                  Stripe no cobra reembolso extra; conserva 3.6% + $3 del cargo
                  original (incluye donación de ese cargo si aplicaba). La
                  comisión de abajo se puede editar si el dashboard difiere
                  (p. ej. con IVA).
                </p>
              </div>
            ) : null}
          </div>

          <ul className="space-y-2">
            {actualLines.map((line) => {
              const qtyDriven = totalFromQtyUnit(
                line.quantity,
                line.unit,
                line.actual || "0",
              ).drivenByQty;
              const stripeEditable =
                line.isSystem && line.category === "comision_stripe";
              const wcaEditable =
                canEditWcaDues &&
                line.isSystem &&
                line.category === "cuota_wca";
              const editable =
                (canEditActuals &&
                  ((!line.isSystem && !line.fromEquipment) ||
                    stripeEditable)) ||
                wcaEditable;
              const wcaOverrideActive =
                wcaEditable &&
                data.budget.wcaDuesOverrideActualCents != null;
              return (
              <li
                key={line.id}
                className="bg-muted/40 space-y-2 rounded-md border p-3"
              >
                <div>
                  {line.labelEditable && editable && !wcaEditable ? (
                    <Input
                      value={line.label}
                      onChange={(e) =>
                        setActualLines((rows) =>
                          rows.map((row) =>
                            row.id === line.id
                              ? { ...row, label: e.target.value }
                              : row,
                          ),
                        )
                      }
                      disabled={pending}
                      placeholder="Etiqueta"
                      aria-label="Etiqueta"
                    />
                  ) : null}
                  <p
                    className={cn(
                      "text-sm font-medium",
                      line.labelEditable &&
                        editable &&
                        !wcaEditable &&
                        "sr-only",
                    )}
                  >
                    {line.label}
                    {line.fromEquipment ? (
                      <span className="text-muted-foreground ml-2 text-xs">
                        (equipo)
                      </span>
                    ) : null}
                  </p>
                  <p className="text-muted-foreground text-xs">
                    Esperado {formatMxnCents(line.expectedCents)}
                    {line.fromEquipment ? " · Registrado en Equipo" : ""}
                    {stripeEditable || wcaEditable ? " · Editable" : ""}
                    {wcaOverrideActive ? " · Pagado en MXN" : ""}
                  </p>
                  {line.category === "cuota_wca" && data.wcaDuesEstimate ? (
                    <p className="text-muted-foreground text-xs">
                      {formatWcaDuesHint(data.wcaDuesEstimate, "actual")}
                    </p>
                  ) : null}
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <MoneyInput
                    value={
                      qtyDriven
                        ? formatMxnInput(
                            totalFromQtyUnit(
                              line.quantity,
                              line.unit,
                              line.actual || "0",
                            ).cents ?? 0,
                          )
                        : line.actual
                    }
                    onChange={(actual) =>
                      setActualLines((rows) =>
                        rows.map((row) =>
                          row.id === line.id
                            ? { ...row, actual, quantity: "", unit: "" }
                            : row,
                        ),
                      )
                    }
                    disabled={!editable || pending || qtyDriven}
                    aria-label="Monto real"
                  />
                  {line.kind === "expense" && !line.isSystem ? (
                    <Select
                      value={line.receiptStatus}
                      disabled={!canEditActuals || pending}
                      onValueChange={(value) =>
                        setActualLines((rows) =>
                          rows.map((row) =>
                            row.id === line.id
                              ? {
                                  ...row,
                                  receiptStatus: value as BudgetReceiptStatus,
                                }
                              : row,
                          ),
                        )
                      }
                    >
                      <SelectTrigger aria-label="Comprobante">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {(
                          Object.keys(
                            BUDGET_RECEIPT_STATUS_LABELS,
                          ) as BudgetReceiptStatus[]
                        ).map((status) => (
                          <SelectItem key={status} value={status}>
                            {BUDGET_RECEIPT_STATUS_LABELS[status]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <p className="text-muted-foreground self-center text-xs">
                      {stripeEditable
                        ? "Sin comprobante (Stripe)"
                        : wcaEditable
                          ? "Pagado en MXN (factura WFC)"
                          : line.isSystem
                            ? "Calculado automáticamente"
                            : line.fromEquipment
                              ? "Equipo"
                              : "Ingreso"}
                    </p>
                  )}
                </div>
                {wcaEditable && !canEditActuals ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={pending}
                      onClick={() => {
                        const cents = parseMxnToCents(line.actual || "0");
                        if (cents == null) {
                          toast.error("Revisa el monto de la cuota WCA");
                          return;
                        }
                        startTransition(async () => {
                          const result =
                            await setBudgetWcaDuesOverrideFromCard({
                              boardId: board.id,
                              cardId,
                              wcaDuesOverrideActualCents: cents,
                            });
                          if (!result.ok) {
                            toast.error(result.message);
                            return;
                          }
                          apply(result.data);
                          toast.success(result.message);
                        });
                      }}
                    >
                      Guardar cuota WCA (MXN)
                    </Button>
                    {wcaOverrideActive ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={pending}
                        onClick={() => {
                          startTransition(async () => {
                            const result =
                              await setBudgetWcaDuesOverrideFromCard({
                                boardId: board.id,
                                cardId,
                                wcaDuesOverrideActualCents: null,
                              });
                            if (!result.ok) {
                              toast.error(result.message);
                              return;
                            }
                            apply(result.data);
                            toast.success(result.message);
                          });
                        }}
                      >
                        Usar estimación
                      </Button>
                    ) : null}
                    <p className="text-muted-foreground text-xs">
                      La WCA factura en USD; captura aquí lo que se pagó en
                      pesos.
                    </p>
                  </div>
                ) : null}
                {wcaEditable && canEditActuals ? (
                  <p className="text-muted-foreground text-xs">
                    La WCA factura en USD; ajusta el monto real pagado en MXN
                    (se guarda con el avance).
                    {wcaOverrideActive ? (
                      <>
                        {" "}
                        <Button
                          type="button"
                          variant="link"
                          className="inline h-auto min-h-0 p-0 text-inherit font-normal underline underline-offset-2"
                          disabled={pending}
                          onClick={() => {
                            startTransition(async () => {
                              const result =
                                await setBudgetWcaDuesOverrideFromCard({
                                  boardId: board.id,
                                  cardId,
                                  wcaDuesOverrideActualCents: null,
                                });
                              if (!result.ok) {
                                toast.error(result.message);
                                return;
                              }
                              apply(result.data);
                              toast.success(result.message);
                            });
                          }}
                        >
                          Usar estimación
                        </Button>
                      </>
                    ) : null}
                  </p>
                ) : null}
                {line.receiptStatus === "missing_reason" ? (
                  <Input
                    value={line.receiptMissingReason}
                    onChange={(e) =>
                      setActualLines((rows) =>
                        rows.map((row) =>
                          row.id === line.id
                            ? {
                                ...row,
                                receiptMissingReason: e.target.value,
                              }
                            : row,
                        ),
                      )
                    }
                    disabled={!canEditActuals || pending}
                    placeholder="Motivo sin comprobante"
                  />
                ) : null}
                {editable && !stripeEditable && !wcaEditable ? (
                  <div className="space-y-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-xs"
                      disabled={pending}
                      onClick={() =>
                        setActualLines((rows) =>
                          rows.map((row) =>
                            row.id === line.id
                              ? { ...row, detailsOpen: !row.detailsOpen }
                              : row,
                          ),
                        )
                      }
                    >
                      <ChevronDown
                        className={cn(
                          "size-3.5 transition-transform",
                          line.detailsOpen && "rotate-180",
                        )}
                      />
                      Detalles
                    </Button>
                    {line.detailsOpen ? (
                      <div className="grid gap-2 sm:grid-cols-2">
                        <div className="space-y-1 sm:col-span-2">
                          <Label className="text-xs">Comentario</Label>
                          <Textarea
                            value={line.notes}
                            onChange={(e) =>
                              setActualLines((rows) =>
                                rows.map((row) =>
                                  row.id === line.id
                                    ? { ...row, notes: e.target.value }
                                    : row,
                                ),
                              )
                            }
                            disabled={pending}
                            rows={2}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs">Cantidad</Label>
                          <Input
                            value={line.quantity}
                            onChange={(e) =>
                              setActualLines((rows) =>
                                rows.map((row) =>
                                  row.id === line.id
                                    ? { ...row, quantity: e.target.value }
                                    : row,
                                ),
                              )
                            }
                            disabled={pending}
                            inputMode="numeric"
                            placeholder="ej. 3"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs">Precio unitario</Label>
                          <MoneyInput
                            value={line.unit}
                            onChange={(unit) =>
                              setActualLines((rows) =>
                                rows.map((row) =>
                                  row.id === line.id
                                    ? { ...row, unit }
                                    : row,
                                ),
                              )
                            }
                            disabled={pending}
                            aria-label="Precio unitario real"
                          />
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : line.notes ? (
                  <p className="text-muted-foreground text-xs">{line.notes}</p>
                ) : null}
              </li>
              );
            })}
            {newLines.map((line) => (
              <li
                key={`new-${line.key}`}
                className="bg-muted/40 space-y-2 rounded-md border p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-medium">
                    {line.kind === "expense" ? "Nuevo gasto" : "Nuevo ingreso"}
                  </p>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    disabled={pending}
                    onClick={() =>
                      setNewLines((rows) =>
                        rows.filter((row) => row.key !== line.key),
                      )
                    }
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <Input
                    value={line.label}
                    onChange={(e) =>
                      setNewLines((rows) =>
                        rows.map((row) =>
                          row.key === line.key
                            ? { ...row, label: e.target.value }
                            : row,
                        ),
                      )
                    }
                    disabled={pending}
                    placeholder="Etiqueta"
                    aria-label="Etiqueta"
                  />
                  <MoneyInput
                    value={line.actual}
                    onChange={(actual) =>
                      setNewLines((rows) =>
                        rows.map((row) =>
                          row.key === line.key ? { ...row, actual } : row,
                        ),
                      )
                    }
                    disabled={pending}
                    aria-label="Monto real"
                  />
                  {line.kind === "expense" ? (
                    <Select
                      value={line.receiptStatus}
                      disabled={pending}
                      onValueChange={(value) =>
                        setNewLines((rows) =>
                          rows.map((row) =>
                            row.key === line.key
                              ? {
                                  ...row,
                                  receiptStatus: value as BudgetReceiptStatus,
                                }
                              : row,
                          ),
                        )
                      }
                    >
                      <SelectTrigger aria-label="Comprobante">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {(
                          Object.keys(
                            BUDGET_RECEIPT_STATUS_LABELS,
                          ) as BudgetReceiptStatus[]
                        ).map((status) => (
                          <SelectItem key={status} value={status}>
                            {BUDGET_RECEIPT_STATUS_LABELS[status]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : null}
                </div>
                {line.kind === "expense" &&
                line.receiptStatus === "missing_reason" ? (
                  <Input
                    value={line.receiptMissingReason}
                    onChange={(e) =>
                      setNewLines((rows) =>
                        rows.map((row) =>
                          row.key === line.key
                            ? { ...row, receiptMissingReason: e.target.value }
                            : row,
                        ),
                      )
                    }
                    disabled={pending}
                    placeholder="Motivo sin comprobante"
                  />
                ) : null}
              </li>
            ))}
          </ul>

          {mode === "final" ? (
            <div className="space-y-1">
              <Label htmlFor="budget-remanente">Uso deseado del remanente</Label>
              <Textarea
                id="budget-remanente"
                value={remanenteNote}
                onChange={(e) => setRemanenteNote(e.target.value)}
                disabled={!canEditActuals || pending}
                rows={3}
              />
            </div>
          ) : null}

          {canEditActuals ? (
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={pending}
                onClick={() => addNewLine("expense")}
              >
                <Plus className="size-4" />
                Gasto
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={pending}
                onClick={() => addNewLine("income")}
              >
                <Plus className="size-4" />
                Ingreso
              </Button>
              {canRegisterEquipment ? equipmentButton : null}
              <Button
                type="button"
                size="sm"
                disabled={pending}
                onClick={() => runActuals(false)}
              >
                Guardar
              </Button>
              <Button
                type="button"
                size="sm"
                variant="brand"
                disabled={pending}
                onClick={() => runActuals(true)}
              >
                {mode === "final"
                  ? "Enviar informe final"
                  : "Enviar primer avance"}
              </Button>
            </div>
          ) : null}

          {data.budget.status === "closed" ? (
            <Button asChild variant="outline" size="sm">
              <a
                href={`/boards/${board.id}/costos/resumen`}
                target="_blank"
                rel="noreferrer"
              >
                <FileDown className="size-4" />
                Descargar resumen PDF
              </a>
            </Button>
          ) : null}
        </div>
      )}

      {canRegisterEquipment && !editRowShown ? (
        <div className="flex flex-wrap gap-2">{equipmentButton}</div>
      ) : null}

      {canRegisterEquipment && equipmentOpen ? (
        <BudgetEquipmentPurchase
          boardId={board.id}
          cardId={cardId}
          competitionName={
            board.competition?.name?.trim() ||
            board.competition?.city ||
            "competencia"
          }
          pending={pending}
          startTransition={startTransition}
          onApplied={(next) => {
            apply(next);
            setEquipmentOpen(false);
          }}
          onCancel={() => setEquipmentOpen(false)}
        />
      ) : null}
    </section>
  );
}

function todayIsoMexico() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Mexico_City",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function BudgetEquipmentPurchase({
  boardId,
  cardId,
  competitionName,
  pending,
  startTransition,
  onApplied,
  onCancel,
}: {
  boardId: number;
  cardId: number;
  competitionName: string;
  pending: boolean;
  startTransition: (fn: () => void) => void;
  onApplied: (next: BudgetCardData | null) => void;
  onCancel: () => void;
}) {
  const [options, setOptions] = React.useState<BudgetEquipmentOptions | null>(
    null,
  );
  const [typeId, setTypeId] = React.useState("");
  const [guardianId, setGuardianId] = React.useState("");
  const [quantity, setQuantity] = React.useState("1");
  const [unit, setUnit] = React.useState("");
  const [date, setDate] = React.useState(todayIsoMexico);
  const [description, setDescription] = React.useState("");

  React.useEffect(() => {
    let cancelled = false;
    loadBudgetEquipmentOptions({ boardId }).then((result) => {
      if (cancelled) return;
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      setOptions(result.data);
      const { guardians, currentUserId } = result.data;
      const self = guardians.find((guardian) => guardian.id === currentUserId);
      setGuardianId((prev) => prev || self?.id || guardians[0]?.id || "");
    });
    return () => {
      cancelled = true;
    };
  }, [boardId]);

  function submit() {
    const equipmentTypeId = Number(typeId);
    const qty = Number(quantity);
    const unitCents = parseMxnToCents(unit);
    if (!Number.isInteger(equipmentTypeId) || equipmentTypeId <= 0) {
      toast.error("Elige el tipo de equipo");
      return;
    }
    if (!guardianId) {
      toast.error("Elige el guardián");
      return;
    }
    if (!Number.isInteger(qty) || qty <= 0) {
      toast.error("Cantidad inválida");
      return;
    }
    if (unitCents == null) {
      toast.error("Revisa el precio unitario");
      return;
    }
    startTransition(async () => {
      const result = await registerBudgetEquipmentFromCard({
        boardId,
        cardId,
        equipmentTypeId,
        guardianUserId: guardianId,
        quantity: qty,
        unitCents,
        date,
        description: description.trim() || undefined,
        source: competitionName,
      });
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      onApplied(result.data);
      setQuantity("1");
      setUnit("");
      setDescription("");
      toast.success(result.message);
    });
  }

  return (
    <div className="space-y-3 rounded-md border p-3">
      <div>
        <p className="text-sm font-medium">Registrar equipo comprado</p>
        <p className="text-muted-foreground text-xs">
          Solo delegados. Crea el gasto en el presupuesto y lo suma al
          inventario de Equipo.
        </p>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="budget-equip-type">Tipo</Label>
          <Select
            value={typeId}
            disabled={pending || !options}
            onValueChange={setTypeId}
          >
            <SelectTrigger id="budget-equip-type" className="w-full">
              <SelectValue placeholder="Selecciona…" />
            </SelectTrigger>
            <SelectContent>
              {(options?.types ?? []).map((type) => (
                <SelectItem key={type.id} value={String(type.id)}>
                  {type.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="budget-equip-guardian">Guardián</Label>
          <Select
            value={guardianId}
            disabled={pending || !options}
            onValueChange={setGuardianId}
          >
            <SelectTrigger id="budget-equip-guardian" className="w-full">
              <SelectValue placeholder="Selecciona…" />
            </SelectTrigger>
            <SelectContent>
              {(options?.guardians ?? []).map((guardian) => (
                <SelectItem key={guardian.id} value={String(guardian.id)}>
                  {guardian.name}
                  {guardian.wcaId ? ` (${guardian.wcaId})` : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="budget-equip-qty">Cantidad</Label>
          <Input
            id="budget-equip-qty"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            disabled={pending}
            inputMode="numeric"
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="budget-equip-unit">Precio unitario</Label>
          <MoneyInput
            id="budget-equip-unit"
            value={unit}
            onChange={setUnit}
            disabled={pending}
            aria-label="Precio unitario del equipo"
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="budget-equip-date">Fecha</Label>
          <Input
            id="budget-equip-date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            disabled={pending}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="budget-equip-desc">Descripción (opcional)</Label>
          <Input
            id="budget-equip-desc"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            disabled={pending}
            placeholder={`Compra para ${competitionName}`}
          />
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          disabled={pending || !options}
          onClick={submit}
        >
          Registrar en Equipo
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={pending}
          onClick={onCancel}
        >
          Cancelar
        </Button>
      </div>
    </div>
  );
}

"use client";

import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";

import type { CompetitionBudgetSheet } from "@workspace/db/budget";
import {
  BUDGET_SPEND_STATUS_LABELS,
  formatMxnCents,
} from "@workspace/db/budget-labels";
import type { AvailableRemanenteOption } from "@workspace/db/capital";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";

import {
  applyRemanenteFromCard,
  decideRemanenteFromCard,
  loadAvailableRemanentesForCard,
  removeRemanenteFromCard,
} from "../../_actions/budget-actions";

export function CardBudgetRemanentes({
  boardId,
  cardId,
  sheet,
  editable,
  onSheetUpdated,
}: {
  boardId: number;
  cardId: number;
  sheet: CompetitionBudgetSheet;
  editable: boolean;
  onSheetUpdated: (next: CompetitionBudgetSheet) => void;
}) {
  const [options, setOptions] = useState<AvailableRemanenteOption[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [isDelegate, setIsDelegate] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [amounts, setAmounts] = useState<Record<number, string>>({});
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    let active = true;
    loadAvailableRemanentesForCard({ boardId, cardId })
      .then((res) => {
        if (!active) return;
        if (res.ok) {
          setOptions(res.options);
          setCurrentUserId(res.currentUserId);
          setIsDelegate(res.isDelegate);
          setAmounts((prev) => {
            const next = { ...prev };
            for (const o of res.options) {
              if (next[o.sourceSettlementId] === undefined) {
                next[o.sourceSettlementId] = (o.availableCents / 100).toFixed(
                  2,
                );
              }
            }
            return next;
          });
        }
        setLoaded(true);
      })
      .catch(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [boardId, cardId]);

  const appliedLines = sheet.lines.filter((l) => l.category === "remanente");
  const optionBySettlementId = new Map(
    options.map((o) => [o.sourceSettlementId, o]),
  );

  if (!loaded || (options.length === 0 && appliedLines.length === 0)) {
    return null;
  }

  function handleApply(option: AvailableRemanenteOption) {
    const raw = (amounts[option.sourceSettlementId] ?? "").replace(/,/g, "");
    const parsed = Number.parseFloat(raw);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      toast.error("Ingresa un monto válido mayor a $0");
      return;
    }
    const amountCents = Math.round(parsed * 100);
    if (amountCents > option.availableCents) {
      toast.error(
        `El monto no puede exceder ${formatMxnCents(option.availableCents)}`,
      );
      return;
    }

    startTransition(async () => {
      const res = await applyRemanenteFromCard({
        boardId,
        cardId,
        sourceSettlementId: option.sourceSettlementId,
        amountCents,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      if (res.data) onSheetUpdated(res.data);
      toast.success(
        option.ownedByCompetitionLead ||
          option.responsibleUserId === currentUserId
          ? "Remanente aplicado al presupuesto"
          : "Solicitud de remanente enviada (requiere aprobación del organizador responsable)",
      );
    });
  }

  function handleRemove(lineId: number) {
    startTransition(async () => {
      const res = await removeRemanenteFromCard({
        boardId,
        cardId,
        lineId,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      if (res.data) onSheetUpdated(res.data);
      toast.success("Remanente quitado del presupuesto");
    });
  }

  function handleDecide(lineId: number, decision: "approved" | "rejected") {
    startTransition(async () => {
      const res = await decideRemanenteFromCard({
        boardId,
        cardId,
        lineId,
        decision,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      if (res.data) onSheetUpdated(res.data);
      toast.success(
        decision === "approved"
          ? "Uso de remanente aprobado"
          : "Uso de remanente rechazado",
      );
    });
  }

  return (
    <div className="border-border bg-muted/30 space-y-2.5 rounded-lg border p-3">
      <div>
        <p className="text-xs font-semibold">Remanentes disponibles</p>
        <p className="text-muted-foreground text-xs">
          Puedes incluir remanentes vigentes como ingreso (total o parcial). Si
          el remanente pertenece a otro organizador principal, requiere su
          aprobación.
        </p>
      </div>

      {appliedLines.length > 0 ? (
        <div className="space-y-1.5">
          {appliedLines.map((line) => {
            const sourceOpt = line.sourceSettlementId
              ? optionBySettlementId.get(line.sourceSettlementId)
              : undefined;
            const canDecide =
              line.spendStatus === "proposed" &&
              (isDelegate ||
                (sourceOpt?.responsibleUserId !== null &&
                  sourceOpt?.responsibleUserId === currentUserId));

            return (
              <div
                key={line.id}
                className="bg-background flex flex-wrap items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-medium">{line.label}</span>
                    <span className="text-muted-foreground">
                      {formatMxnCents(line.actualCents ?? line.expectedCents)}
                    </span>
                    {line.spendStatus !== "none" ? (
                      <Badge
                        variant={
                          line.spendStatus === "approved"
                            ? "secondary"
                            : line.spendStatus === "rejected"
                              ? "destructive"
                              : "outline"
                        }
                        className="text-[10px]"
                      >
                        {BUDGET_SPEND_STATUS_LABELS[line.spendStatus]}
                      </Badge>
                    ) : null}
                  </div>
                  {line.notes ? (
                    <p className="text-muted-foreground text-[11px]">
                      {line.notes}
                    </p>
                  ) : null}
                </div>
                <div className="flex items-center gap-1">
                  {canDecide ? (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 px-2 text-xs"
                        disabled={pending}
                        onClick={() => handleDecide(line.id, "approved")}
                      >
                        Aprobar
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-xs text-red-700"
                        disabled={pending}
                        onClick={() => handleDecide(line.id, "rejected")}
                      >
                        Rechazar
                      </Button>
                    </>
                  ) : null}
                  {editable ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-xs"
                      disabled={pending}
                      onClick={() => handleRemove(line.id)}
                    >
                      Quitar
                    </Button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      {editable && options.length > 0 ? (
        <div className="space-y-2">
          {options.map((opt) => {
            const alreadyApplied = appliedLines.some(
              (l) => l.sourceSettlementId === opt.sourceSettlementId,
            );
            const needsApproval =
              !opt.ownedByCompetitionLead &&
              opt.responsibleUserId !== currentUserId;
            return (
              <div
                key={opt.sourceSettlementId}
                className="bg-background flex flex-wrap items-center justify-between gap-2 rounded-md border px-2.5 py-2 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="truncate font-medium">
                      {opt.competitionName}
                    </p>
                    {needsApproval ? (
                      <Badge
                        variant="outline"
                        className="h-auto max-w-full shrink whitespace-normal text-left text-[10px]"
                      >
                        Requiere aprobación
                        {opt.responsibleName
                          ? ` de ${opt.responsibleName}`
                          : ""}
                      </Badge>
                    ) : null}
                  </div>
                  <p className="text-muted-foreground">
                    Disponible:{" "}
                    <span className="text-foreground font-medium">
                      {formatMxnCents(opt.availableCents)}
                    </span>
                    {opt.holderName ? ` · Resguardo: ${opt.holderName}` : ""}
                    {opt.remanenteExpiresOn
                      ? ` · Vence: ${opt.remanenteExpiresOn}`
                      : ""}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <Input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={(opt.availableCents / 100).toFixed(2)}
                    className="h-7 w-24 text-xs"
                    aria-label={`Monto de remanente de ${opt.competitionName}`}
                    value={amounts[opt.sourceSettlementId] ?? ""}
                    onChange={(e) =>
                      setAmounts((prev) => ({
                        ...prev,
                        [opt.sourceSettlementId]: e.target.value,
                      }))
                    }
                    disabled={pending}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 px-2.5 text-xs"
                    disabled={pending}
                    onClick={() => handleApply(opt)}
                  >
                    {alreadyApplied
                      ? "Actualizar"
                      : needsApproval
                        ? "Solicitar"
                        : "Aplicar"}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

"use client";

import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";

import type { CompetitionBudgetSheet } from "@workspace/db/budget";
import { formatMxnCents } from "@workspace/db/budget-labels";
import type { AvailableRemanenteOption } from "@workspace/db/capital";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";

import {
  applyRemanenteFromCard,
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
      toast.success("Remanente aplicado al presupuesto");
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

  return (
    <div className="border-border bg-muted/30 space-y-2.5 rounded-lg border p-3">
      <div>
        <p className="text-xs font-semibold">
          Remanentes disponibles del organizador principal
        </p>
        <p className="text-muted-foreground text-xs">
          Puedes incluir remanentes vigentes de competencias anteriores como
          ingreso de este presupuesto (total o parcial).
        </p>
      </div>

      {appliedLines.length > 0 ? (
        <div className="space-y-1.5">
          {appliedLines.map((line) => (
            <div
              key={line.id}
              className="bg-background flex flex-wrap items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-xs"
            >
              <div>
                <span className="font-medium">{line.label}</span>
                <span className="text-muted-foreground ml-2">
                  {formatMxnCents(line.actualCents ?? line.expectedCents)}
                </span>
              </div>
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
          ))}
        </div>
      ) : null}

      {editable && options.length > 0 ? (
        <div className="space-y-2">
          {options.map((opt) => {
            const alreadyApplied = appliedLines.some(
              (l) => l.sourceSettlementId === opt.sourceSettlementId,
            );
            return (
              <div
                key={opt.sourceSettlementId}
                className="bg-background flex flex-wrap items-center justify-between gap-2 rounded-md border px-2.5 py-2 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{opt.competitionName}</p>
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
                    {alreadyApplied ? "Actualizar" : "Aplicar"}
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

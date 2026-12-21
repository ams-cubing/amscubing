"use client";

import { useState } from "react";
import { ActionForm } from "@workspace/ui/components/action-form";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select";
import {
  EQUIPMENT_STATUS_LABELS,
  RETURN_STATUSES,
} from "@workspace/db/equipment-labels";
import type { EquipmentLoanLineRow } from "@workspace/db/equipment";

import { returnLoanAction } from "../_actions/loans";
import { SubmitButton } from "./submit-button";

const NOT_RETURNED = "pending";

export function ReturnForm({
  loanId,
  lines,
}: {
  loanId: number;
  lines: EquipmentLoanLineRow[];
}) {
  const openUnits = lines.filter(
    (line) => line.itemId != null && line.returnedQuantity < line.quantity,
  );
  const openBulk = lines.filter(
    (line) => line.itemId == null && line.returnedQuantity < line.quantity,
  );

  const [unitStatus, setUnitStatus] = useState<Record<number, string>>(() =>
    Object.fromEntries(openUnits.map((line) => [line.id, "functional"])),
  );
  const [bulkReturn, setBulkReturn] = useState<
    Record<number, { returned: number; lost: number }>
  >(() =>
    Object.fromEntries(
      openBulk.map((line) => [
        line.id,
        { returned: line.quantity - line.returnedQuantity, lost: 0 },
      ]),
    ),
  );

  const returns = {
    items: openUnits
      .filter((line) => (unitStatus[line.id] ?? NOT_RETURNED) !== NOT_RETURNED)
      .map((line) => ({ lineId: line.id, status: unitStatus[line.id] })),
    bulk: openBulk.map((line) => ({
      lineId: line.id,
      returned: bulkReturn[line.id]?.returned ?? 0,
      lost: bulkReturn[line.id]?.lost ?? 0,
    })),
  };

  if (openUnits.length === 0 && openBulk.length === 0) return null;

  return (
    <ActionForm action={returnLoanAction} className="space-y-4">
      <input type="hidden" name="loanId" value={loanId} />
      <input type="hidden" name="returns" value={JSON.stringify(returns)} />

      {openUnits.length > 0 ? (
        <div className="divide-y rounded-md border">
          {openUnits.map((line) => (
            <div
              key={line.id}
              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm"
            >
              <span>
                <span className="font-mono">{line.sku}</span>{" "}
                <span className="text-muted-foreground">{line.typeName}</span>
              </span>
              <Select
                value={unitStatus[line.id] ?? NOT_RETURNED}
                onValueChange={(value) =>
                  setUnitStatus((prev) => ({
                    ...prev,
                    [line.id]: value,
                  }))
                }
              >
                <SelectTrigger
                  aria-label={`Estado de ${line.sku}`}
                  className="w-48"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NOT_RETURNED}>Aún no se devuelve</SelectItem>
                  {RETURN_STATUSES.map((status) => (
                    <SelectItem key={status} value={status}>
                      {status === "lost"
                        ? "No regresó (extraviado)"
                        : `Devuelto · ${EQUIPMENT_STATUS_LABELS[status]}`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ))}
        </div>
      ) : null}

      {openBulk.length > 0 ? (
        <div className="divide-y rounded-md border">
          {openBulk.map((line) => {
            const pending = line.quantity - line.returnedQuantity;
            const value = bulkReturn[line.id] ?? { returned: 0, lost: 0 };
            const set = (field: "returned" | "lost", raw: string) =>
              setBulkReturn((prev) => ({
                ...prev,
                [line.id]: {
                  ...value,
                  [field]: Math.max(0, Math.min(pending, Number(raw) || 0)),
                },
              }));
            return (
              <div
                key={line.id}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm"
              >
                <span>
                  {line.typeName}{" "}
                  <span className="text-muted-foreground">
                    ({pending} pendiente(s))
                  </span>
                </span>
                <div className="flex items-center gap-2">
                  <Label className="gap-1 text-xs font-normal">
                    Devueltos
                    <Input
                      type="number"
                      min={0}
                      max={pending}
                      className="w-20"
                      value={value.returned}
                      onChange={(e) => set("returned", e.target.value)}
                    />
                  </Label>
                  <Label className="gap-1 text-xs font-normal">
                    Extraviados
                    <Input
                      type="number"
                      min={0}
                      max={pending}
                      className="w-20"
                      value={value.lost}
                      onChange={(e) => set("lost", e.target.value)}
                    />
                  </Label>
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      <div className="flex justify-end">
        <SubmitButton>Registrar devolución</SubmitButton>
      </div>
    </ActionForm>
  );
}

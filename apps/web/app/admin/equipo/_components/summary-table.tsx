import { Status, StatusLabel } from "@workspace/ui/components/status";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table";
import {
  groupDocumentsByType,
  type EquipmentTypeDocumentLink,
  type InventorySummaryRow,
} from "@workspace/db/equipment";

import {
  LOAN_STATUS_TONES,
  STATUS_TONES,
  type StatusTone,
} from "@workspace/db/equipment-labels";

import { TypeDocumentLinks } from "./type-documents";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function Unavailable({ row }: { row: InventorySummaryRow }) {
  const parts: { count: number; label: string; tone: StatusTone }[] = [
    {
      count: row.onLoan,
      label: plural(row.onLoan, "prestado"),
      tone: LOAN_STATUS_TONES.active,
    },
    {
      count: row.reserved,
      label: plural(row.reserved, "reservado"),
      tone: "info" as const,
    },
    {
      count: row.faulty,
      label: plural(row.faulty, "defectuoso"),
      tone: STATUS_TONES.faulty,
    },
    {
      count: row.inRepair,
      label: `${row.inRepair} en reparación`,
      tone: STATUS_TONES.in_repair,
    },
    {
      count: row.lost,
      label: plural(row.lost, "extraviado"),
      tone: STATUS_TONES.lost,
    },
  ].filter((part) => part.count > 0);

  if (parts.length === 0) {
    return <span className="text-muted-foreground">—</span>;
  }
  return (
    <div className="flex flex-wrap gap-1">
      {parts.map((part) => (
        <Status key={part.label} variant={part.tone}>
          <StatusLabel>{part.label}</StatusLabel>
        </Status>
      ))}
    </div>
  );
}

export function SummaryTable({
  rows,
  documents,
}: {
  rows: InventorySummaryRow[];
  documents: readonly EquipmentTypeDocumentLink[];
}) {
  const documentsByType = groupDocumentsByType(documents);
  if (rows.length === 0) {
    return (
      <p className="text-muted-foreground rounded-lg border p-6 text-sm">
        Aún no hay tipos de equipo. Créalos en Adquisiciones → Catálogo.
      </p>
    );
  }

  return (
    <div className="bg-card overflow-x-auto rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Equipo</TableHead>
            <TableHead className="text-right">Total</TableHead>
            <TableHead className="text-right">Disponibles</TableHead>
            <TableHead>Fuera de stock</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.type.id}>
              <TableCell>
                <div className="flex flex-wrap items-center gap-2 font-medium">
                  {row.type.name}
                  {row.type.obsoleteAt ? (
                    <Status>
                      <StatusLabel>Obsoleto</StatusLabel>
                    </Status>
                  ) : null}
                </div>
                <div className="text-muted-foreground text-xs">
                  {row.type.skuPrefix} ·{" "}
                  {row.type.tracking === "serialized"
                    ? "por unidad"
                    : "por cantidad"}
                </div>
                <TypeDocumentLinks
                  documents={documentsByType.get(row.type.id) ?? []}
                />
              </TableCell>
              <TableCell className="text-right font-semibold">
                {row.total}
              </TableCell>
              <TableCell className="text-right">
                {row.available === 0 ? (
                  <span className="text-muted-foreground">0</span>
                ) : (
                  <span className="text-emerald-700">{row.available}</span>
                )}
              </TableCell>
              <TableCell>
                <Unavailable row={row} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

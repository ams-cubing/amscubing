"use client";

import type { Route } from "next";
import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRightLeft, X } from "lucide-react";
import {
  ActionBar,
  ActionBarClose,
  ActionBarGroup,
  ActionBarItem,
  ActionBarSelection,
  ActionBarSeparator,
} from "@workspace/ui/components/action-bar";
import { Checkbox } from "@workspace/ui/components/checkbox";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table";
import {
  EQUIPMENT_STATUS_LABELS,
  type EquipmentStatus,
} from "@workspace/db/equipment-labels";
import type {
  EquipmentItemRow,
  EquipmentPerson,
} from "@workspace/db/equipment";

import { transferItemsAction } from "../_actions/inventory";
import { competitionPanelUrl } from "../_lib/calendar-links";
import { EquipmentStatusBadge, ReservedBadge } from "./badges";
import { FormDialog } from "./form-dialog";

const ALL = "all";

export function ItemsTable({
  items,
  guardians,
  initialGuardianId,
  currentUserId,
}: {
  items: EquipmentItemRow[];
  guardians: EquipmentPerson[];
  initialGuardianId: string | null;
  currentUserId: string | null;
}) {
  const [query, setQuery] = useState("");
  const [typeName, setTypeName] = useState(ALL);
  const [guardianId, setGuardianId] = useState(() =>
    initialGuardianId &&
    items.some((item) => item.guardian?.id === initialGuardianId)
      ? initialGuardianId
      : ALL,
  );
  const [status, setStatus] = useState(ALL);
  const [source, setSource] = useState(ALL);
  const [selected, setSelected] = useState<Set<number>>(new Set());

  const typeNames = useMemo(
    () => [...new Set(items.map((item) => item.typeName))],
    [items],
  );
  const sources = useMemo(
    () =>
      [
        ...new Set(items.map((item) => item.source).filter(Boolean)),
      ] as string[],
    [items],
  );
  const holders = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of items) {
      if (item.guardian) map.set(item.guardian.id, item.guardian.name);
    }
    return [...map].sort((a, b) => a[1].localeCompare(b[1], "es"));
  }, [items]);

  const filtered = useMemo(() => {
    const q = query.trim().toUpperCase();
    const isOwn = (item: EquipmentItemRow) =>
      currentUserId != null && item.guardian?.id === currentUserId;
    return items
      .filter(
        (item) =>
          (!q ||
            item.sku.includes(q) ||
            item.notes?.toUpperCase().includes(q)) &&
          (typeName === ALL || item.typeName === typeName) &&
          (guardianId === ALL || item.guardian?.id === guardianId) &&
          (status === ALL ||
            (status === "on_loan"
              ? item.onLoanId != null
              : status === "reserved"
                ? item.reservedFor != null
                : item.status === status)) &&
          (source === ALL || item.source === source),
      )
      .sort((a, b) => Number(isOwn(b)) - Number(isOwn(a)));
  }, [items, query, typeName, guardianId, status, source, currentUserId]);

  const toggle = (id: number) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const selectable = filtered.filter(
    (item) => item.onLoanId == null && item.reservedFor == null,
  );
  const allSelected =
    selectable.length > 0 && selectable.every((item) => selected.has(item.id));

  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        <Input
          placeholder="Buscar SKU o nota"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <Select value={typeName} onValueChange={setTypeName}>
          <SelectTrigger aria-label="Equipo" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Todos los equipos</SelectItem>
            {typeNames.map((name) => (
              <SelectItem key={name} value={name}>
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={guardianId} onValueChange={setGuardianId}>
          <SelectTrigger aria-label="Guardián" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Todos los guardianes</SelectItem>
            {holders.map(([id, name]) => (
              <SelectItem key={id} value={id}>
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger aria-label="Estado" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Todos los estados</SelectItem>
            {(Object.keys(EQUIPMENT_STATUS_LABELS) as EquipmentStatus[])
              .filter((s) => s !== "retired")
              .map((s) => (
                <SelectItem key={s} value={s}>
                  {EQUIPMENT_STATUS_LABELS[s]}
                </SelectItem>
              ))}
            <SelectItem value="on_loan">Prestados</SelectItem>
            <SelectItem value="reserved">Reservados</SelectItem>
          </SelectContent>
        </Select>
        <Select value={source} onValueChange={setSource}>
          <SelectTrigger aria-label="Procedencia" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Toda procedencia</SelectItem>
            {sources.map((s) => (
              <SelectItem key={s} value={s}>
                {s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="text-muted-foreground">
          {filtered.length} de {items.length} unidades
          {selected.size > 0 ? ` · ${selected.size} seleccionadas` : ""}
        </span>
      </div>

      <div className="bg-card overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">
                <Checkbox
                  checked={allSelected}
                  aria-label="Seleccionar todo"
                  onCheckedChange={(checked) =>
                    setSelected(
                      checked
                        ? new Set(selectable.map((item) => item.id))
                        : new Set(),
                    )
                  }
                />
              </TableHead>
              <TableHead>SKU</TableHead>
              <TableHead>Equipo</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead>Guardián</TableHead>
              <TableHead>Procedencia</TableHead>
              <TableHead>Notas</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((item) => (
              <TableRow key={item.id}>
                <TableCell>
                  <Checkbox
                    checked={selected.has(item.id)}
                    disabled={item.onLoanId != null || item.reservedFor != null}
                    aria-label={`Seleccionar ${item.sku}`}
                    onCheckedChange={() => toggle(item.id)}
                  />
                </TableCell>
                <TableCell className="font-mono">
                  <Link
                    href={
                      `/admin/equipo/${encodeURIComponent(item.sku)}` as Route
                    }
                    className="hover:underline"
                  >
                    {item.sku}
                  </Link>
                </TableCell>
                <TableCell>{item.typeName}</TableCell>
                <TableCell>
                  <div className="flex flex-wrap items-center gap-1">
                    <EquipmentStatusBadge status={item.status} />
                    {item.onLoanId != null ? (
                      <Link
                        href={
                          `/admin/equipo/prestamos/${item.onLoanId}` as Route
                        }
                        className="text-xs text-amber-700 hover:underline"
                      >
                        Prestado
                      </Link>
                    ) : null}
                    {item.reservedFor ? (
                      <a
                        href={competitionPanelUrl(
                          item.reservedFor.competitionId,
                        )}
                      >
                        <ReservedBadge competition={item.reservedFor.name} />
                      </a>
                    ) : null}
                  </div>
                </TableCell>
                <TableCell>{item.guardian?.name ?? "—"}</TableCell>
                <TableCell>{item.source ?? "—"}</TableCell>
                <TableCell className="text-muted-foreground max-w-xs truncate">
                  {item.notes}
                </TableCell>
              </TableRow>
            ))}
            {filtered.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={7}
                  className="text-muted-foreground py-8 text-center"
                >
                  Sin resultados
                </TableCell>
              </TableRow>
            ) : null}
          </TableBody>
        </Table>
      </div>

      <ActionBar
        open={selected.size > 0}
        onOpenChange={(open) => {
          if (!open) setSelected(new Set());
        }}
        onEscapeKeyDown={(event) => {
          if (document.querySelector('[role="dialog"]')) event.preventDefault();
        }}
      >
        <ActionBarSelection>
          {selected.size} seleccionada(s)
          <ActionBarSeparator />
          <ActionBarClose aria-label="Limpiar selección">
            <X />
          </ActionBarClose>
        </ActionBarSelection>
        <ActionBarGroup>
          <FormDialog
            title={`Transferir ${selected.size} unidad(es)`}
            description="El nuevo guardián recibirá una notificación."
            action={async (state, data) => {
              const result = await transferItemsAction(state, data);
              if (result.ok) setSelected(new Set());
              return result;
            }}
            submitLabel="Transferir"
            trigger={
              <ActionBarItem
                variant="default"
                onSelect={(event) => event.preventDefault()}
              >
                <ArrowRightLeft />
                Transferir
              </ActionBarItem>
            }
          >
            <input
              type="hidden"
              name="itemIds"
              value={JSON.stringify([...selected])}
            />
            <div className="space-y-2">
              <Label>Nuevo guardián</Label>
              <Select name="toUserId" required>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Selecciona un delegado" />
                </SelectTrigger>
                <SelectContent>
                  {guardians.map((g) => (
                    <SelectItem key={g.id} value={g.id}>
                      {g.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Nota (opcional)</Label>
              <Input name="note" />
            </div>
          </FormDialog>
        </ActionBarGroup>
      </ActionBar>
    </div>
  );
}

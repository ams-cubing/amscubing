"use client";

import { useMemo, useState } from "react";
import { ExternalLink, Pencil, Plus, Trash2 } from "lucide-react";

import type { SettlementListRow } from "@workspace/db/capital";
import {
  AMS_SETTLEMENT_STATUS_LABELS,
  formatMxnFromCents,
} from "@workspace/db/capital-labels";
import { ActionForm } from "@workspace/ui/components/action-form";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import { Checkbox } from "@workspace/ui/components/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog";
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

import {
  createSettlementAction,
  deleteSettlementAction,
  updateSettlementAction,
} from "../../_actions/capital";
import type {
  CapitalCompetitionOption,
  CapitalDelegateOption,
} from "../../_lib/queries";

const NONE = "none";

function centsToInput(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return "";
  return (cents / 100).toFixed(2);
}

export function SettlementsClient({
  settlements,
  delegates,
  competitions,
  calendarUrl,
}: {
  settlements: SettlementListRow[];
  delegates: CapitalDelegateOption[];
  competitions: CapitalCompetitionOption[];
  calendarUrl: string;
}) {
  const [search, setSearch] = useState("");
  const [holderFilter, setHolderFilter] = useState("all");
  const [yearFilter, setYearFilter] = useState("all");
  const [onlyExpired, setOnlyExpired] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<SettlementListRow | null>(null);
  const [selectedCompId, setSelectedCompId] = useState<string>(NONE);
  const [compName, setCompName] = useState<string>("");
  const [respName, setRespName] = useState<string>("");
  const [respWcaId, setRespWcaId] = useState<string>("");

  const years = useMemo(() => {
    const set = new Set<string>();
    for (const s of settlements) {
      if (s.date) set.add(s.date.slice(0, 4));
    }
    return [...set].sort().reverse();
  }, [settlements]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return settlements.filter((s) => {
      if (holderFilter !== "all") {
        if (holderFilter === "unassigned" && s.holderUserId !== null) {
          return false;
        }
        if (holderFilter !== "unassigned" && s.holderUserId !== holderFilter) {
          return false;
        }
      }
      if (yearFilter !== "all") {
        if (!s.date || !s.date.startsWith(yearFilter)) return false;
      }
      if (onlyExpired && !s.isExpiredRemanente) return false;
      if (q) {
        const hay = [
          s.competitionName,
          s.stateName,
          s.responsibleName,
          s.responsibleWcaId,
          s.holderName,
          s.notes,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [settlements, search, holderFilter, yearFilter, onlyExpired]);

  function openCreate() {
    setEditing(null);
    setSelectedCompId(NONE);
    setCompName("");
    setRespName("");
    setRespWcaId("");
    setDialogOpen(true);
  }

  function openEdit(row: SettlementListRow) {
    setEditing(row);
    setSelectedCompId(row.competitionId ? String(row.competitionId) : NONE);
    setCompName(row.competitionName);
    setRespName(row.responsibleName ?? "");
    setRespWcaId(row.responsibleWcaId ?? "");
    setDialogOpen(true);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Input
            placeholder="Buscar competencia, responsable, notas…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-64 bg-white"
          />
          <Select value={holderFilter} onValueChange={setHolderFilter}>
            <SelectTrigger aria-label="Filtrar por delegado">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos los delegados</SelectItem>
              {delegates.map((d) => (
                <SelectItem key={d.id} value={d.id}>
                  {d.name}
                </SelectItem>
              ))}
              <SelectItem value="unassigned">Sin delegado</SelectItem>
            </SelectContent>
          </Select>
          <Select value={yearFilter} onValueChange={setYearFilter}>
            <SelectTrigger aria-label="Filtrar por año">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos los años</SelectItem>
              {years.map((y) => (
                <SelectItem key={y} value={String(y)}>
                  {y}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="flex items-center gap-1.5">
            <Checkbox
              id="settlements-only-expired"
              checked={onlyExpired}
              onCheckedChange={(checked) => setOnlyExpired(checked === true)}
            />
            <Label htmlFor="settlements-only-expired" className="font-normal">
              Solo remanentes vencidos
            </Label>
          </div>
        </div>

        <Button type="button" size="sm" onClick={openCreate}>
          <Plus className="size-4" />
          Nueva liquidación
        </Button>
      </div>

      <p className="text-xs text-black/60">
        Mostrando {filtered.length} de {settlements.length} registros.
      </p>

      <div className="overflow-x-auto rounded-xl border border-black/10 bg-white shadow-xs">
        <table className="w-full min-w-[56rem] text-left text-xs">
          <thead className="border-b border-black/10 bg-black/[0.03] uppercase tracking-wide text-black/60">
            <tr>
              <th className="px-3 py-2.5 font-semibold">Fecha</th>
              <th className="px-3 py-2.5 font-semibold">Competencia</th>
              <th className="px-3 py-2.5 font-semibold">Responsable</th>
              <th className="px-3 py-2.5 text-right font-semibold">Total</th>
              <th className="px-3 py-2.5 text-right font-semibold">
                Resguardo AMS
              </th>
              <th className="px-3 py-2.5 text-right font-semibold">
                Remanente
              </th>
              <th className="px-3 py-2.5 font-semibold">Vence</th>
              <th className="px-3 py-2.5 font-semibold">Delegado</th>
              <th className="px-3 py-2.5 text-right font-semibold">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-black/10">
            {filtered.map((s) => (
              <tr key={s.id} className="align-top hover:bg-black/[0.015]">
                <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-black/70">
                  {s.date ?? "Sin fecha"}
                </td>
                <td className="px-3 py-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {s.competitionId ? (
                      <a
                        href={`${calendarUrl}/panel/competencias/${s.competitionId}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-ams-navy hover:underline"
                      >
                        {s.competitionName}
                        <ExternalLink className="size-3" />
                      </a>
                    ) : (
                      <span className="font-medium text-ams-navy">
                        {s.competitionName}
                      </span>
                    )}
                    {s.budgetId ? (
                      <Badge variant="secondary" className="text-[10px]">
                        Presupuesto
                      </Badge>
                    ) : null}
                    {s.status === "pending" ? (
                      <Badge variant="outline" className="text-[10px]">
                        {AMS_SETTLEMENT_STATUS_LABELS.pending}
                      </Badge>
                    ) : null}
                    {s.isExpiredRemanente ? (
                      <Badge variant="destructive" className="text-[10px]">
                        Vencido
                      </Badge>
                    ) : null}
                  </div>
                  {s.stateName ? (
                    <p className="text-[11px] text-black/50">{s.stateName}</p>
                  ) : null}
                  {s.notes ? (
                    <p className="mt-0.5 max-w-md text-[11px] text-black/70">
                      {s.notes}
                    </p>
                  ) : null}
                </td>
                <td className="px-3 py-2.5">
                  <div>{s.responsibleName ?? "—"}</div>
                  {s.responsibleWcaId ? (
                    <div className="font-mono text-[11px] text-black/50">
                      {s.responsibleWcaId}
                    </div>
                  ) : null}
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">
                  {s.totalCents !== null
                    ? formatMxnFromCents(s.totalCents)
                    : "—"}
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right font-medium tabular-nums">
                  {s.amsReserveCents !== null
                    ? formatMxnFromCents(s.amsReserveCents)
                    : "—"}
                </td>
                <td
                  className={`whitespace-nowrap px-3 py-2.5 text-right font-medium tabular-nums ${
                    (s.remanenteCents ?? 0) < 0 ? "text-red-700" : ""
                  }`}
                >
                  {s.remanenteCents !== null
                    ? formatMxnFromCents(s.remanenteCents)
                    : "—"}
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-black/70">
                  {s.remanenteExpiresOn ?? "—"}
                </td>
                <td className="whitespace-nowrap px-3 py-2.5">
                  {s.holderName ?? "—"}
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right">
                  <div className="inline-flex items-center gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2"
                      onClick={() => openEdit(s)}
                      aria-label={`Editar ${s.competitionName}`}
                    >
                      <Pencil className="size-3.5" />
                    </Button>
                    <ActionForm action={deleteSettlementAction}>
                      <input type="hidden" name="id" value={s.id} />
                      <Button
                        type="submit"
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-red-700 hover:text-red-800"
                        aria-label={`Eliminar ${s.competitionName}`}
                        onClick={(e) => {
                          if (
                            !window.confirm(
                              `¿Eliminar la liquidación de "${s.competitionName}"?`,
                            )
                          ) {
                            e.preventDefault();
                          }
                        }}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </ActionForm>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {editing ? "Editar liquidación" : "Nueva liquidación"}
            </DialogTitle>
          </DialogHeader>

          <ActionForm
            action={editing ? updateSettlementAction : createSettlementAction}
            onSuccess={() => setDialogOpen(false)}
            className="space-y-4"
          >
            {editing ? (
              <input type="hidden" name="id" value={editing.id} />
            ) : null}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="s-comp">
                  Competencia en sistema (opcional)
                </Label>
                <Select
                  name="competitionId"
                  value={selectedCompId}
                  onValueChange={(val) => {
                    setSelectedCompId(val);
                    const found = competitions.find(
                      (c) => String(c.id) === val,
                    );
                    if (found) {
                      if (!compName) setCompName(found.name);
                      if (!respName && found.leadOrganizerName) {
                        setRespName(found.leadOrganizerName);
                      }
                      if (!respWcaId && found.leadOrganizerWcaId) {
                        setRespWcaId(found.leadOrganizerWcaId);
                      }
                    }
                  }}
                >
                  <SelectTrigger id="s-comp" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>Sin ligar</SelectItem>
                    {competitions.map((c) => (
                      <SelectItem key={c.id} value={String(c.id)}>
                        {c.name} ({c.startDate})
                        {c.budgetId ? " · Presupuesto" : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label htmlFor="s-name">Nombre de competencia *</Label>
                <Input
                  id="s-name"
                  name="competitionName"
                  required
                  value={compName}
                  onChange={(e) => setCompName(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="s-date">Fecha</Label>
                <Input
                  id="s-date"
                  name="date"
                  type="date"
                  defaultValue={editing?.date ?? ""}
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="s-status">Estado</Label>
                <Select
                  name="status"
                  defaultValue={editing?.status ?? "settled"}
                >
                  <SelectTrigger id="s-status" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="settled">Liquidado</SelectItem>
                    <SelectItem value="pending">Pendiente</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label htmlFor="s-state">Estado (entidad)</Label>
                <Input
                  id="s-state"
                  name="stateName"
                  defaultValue={editing?.stateName ?? ""}
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="s-holder">Delegado (resguardo)</Label>
                <Select
                  name="holderUserId"
                  defaultValue={editing?.holderUserId ?? NONE}
                >
                  <SelectTrigger id="s-holder" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>Sin delegado</SelectItem>
                    {delegates.map((d) => (
                      <SelectItem key={d.id} value={d.id}>
                        {d.name} ({d.wcaId})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label htmlFor="s-resp-name">
                  Responsable (org. principal)
                </Label>
                <Input
                  id="s-resp-name"
                  name="responsibleName"
                  value={respName}
                  onChange={(e) => setRespName(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="s-resp-wca">WCA ID responsable</Label>
                <Input
                  id="s-resp-wca"
                  name="responsibleWcaId"
                  value={respWcaId}
                  onChange={(e) => setRespWcaId(e.target.value)}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="s-total">Total (MXN)</Label>
                <Input
                  id="s-total"
                  name="total"
                  type="number"
                  step="0.01"
                  defaultValue={centsToInput(editing?.totalCents)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="s-del-exp">Gastos delegatura</Label>
                <Input
                  id="s-del-exp"
                  name="delegateExpenses"
                  type="number"
                  step="0.01"
                  defaultValue={centsToInput(editing?.delegateExpensesCents)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="s-wca">Dues WCA</Label>
                <Input
                  id="s-wca"
                  name="wcaDues"
                  type="number"
                  step="0.01"
                  defaultValue={centsToInput(editing?.wcaDuesCents)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="s-ams">Resguardo AMS</Label>
                <Input
                  id="s-ams"
                  name="amsReserve"
                  type="number"
                  step="0.01"
                  defaultValue={centsToInput(editing?.amsReserveCents)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="s-other">Otros gastos</Label>
                <Input
                  id="s-other"
                  name="otherExpenses"
                  type="number"
                  step="0.01"
                  defaultValue={centsToInput(editing?.otherExpensesCents)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="s-rem">Remanente (puede ser negativo)</Label>
                <Input
                  id="s-rem"
                  name="remanente"
                  type="number"
                  step="0.01"
                  defaultValue={centsToInput(editing?.remanenteCents)}
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="s-exp">Vence remanente</Label>
              <Input
                id="s-exp"
                name="remanenteExpiresOn"
                type="date"
                defaultValue={editing?.remanenteExpiresOn ?? ""}
              />
              <p className="text-xs text-black/55">
                Si se deja vacío, vence 1 año después del fin de la competencia.
              </p>
            </div>

            <div className="space-y-1">
              <Label htmlFor="s-notes">Notas</Label>
              <Textarea
                id="s-notes"
                name="notes"
                rows={3}
                defaultValue={editing?.notes ?? ""}
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
              >
                Cancelar
              </Button>
              <Button type="submit">Guardar</Button>
            </div>
          </ActionForm>
        </DialogContent>
      </Dialog>
    </div>
  );
}

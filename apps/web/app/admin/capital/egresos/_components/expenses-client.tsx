"use client";

import type { Route } from "next";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";

import type { ExpenseListRow } from "@workspace/db/capital";
import { formatMxnFromCents } from "@workspace/db/capital-labels";
import { ActionForm } from "@workspace/ui/components/action-form";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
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
  createExpenseAction,
  deleteExpenseAction,
  updateExpenseAction,
} from "../../_actions/capital";
import type {
  CapitalAcquisitionOption,
  CapitalDelegateOption,
} from "../../_lib/queries";

const NONE = "none";

export function ExpensesClient({
  expenses,
  delegates,
  acquisitions,
}: {
  expenses: ExpenseListRow[];
  delegates: CapitalDelegateOption[];
  acquisitions: CapitalAcquisitionOption[];
}) {
  const [search, setSearch] = useState("");
  const [holderFilter, setHolderFilter] = useState("all");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<ExpenseListRow | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses.filter((e) => {
      if (holderFilter !== "all" && e.holderUserId !== holderFilter) {
        return false;
      }
      if (q) {
        const hay = [
          e.concept,
          e.holderName,
          e.receiptLabel,
          e.notes,
          e.acquisitionDescription,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [expenses, search, holderFilter]);

  const filteredTotal = useMemo(
    () => filtered.reduce((sum, e) => sum + e.amountCents, 0),
    [filtered],
  );

  function openCreate() {
    setEditing(null);
    setDialogOpen(true);
  }

  function openEdit(row: ExpenseListRow) {
    setEditing(row);
    setDialogOpen(true);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Input
            placeholder="Buscar concepto, delegado, notas…"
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
            </SelectContent>
          </Select>
        </div>

        <Button type="button" size="sm" onClick={openCreate}>
          <Plus className="size-4" />
          Nuevo egreso
        </Button>
      </div>

      <p className="text-xs text-black/60">
        Mostrando {filtered.length} egresos · Total:{" "}
        <span className="font-semibold text-ams-navy">
          {formatMxnFromCents(filteredTotal)}
        </span>
      </p>

      <div className="overflow-x-auto rounded-xl border border-black/10 bg-white shadow-xs">
        <table className="w-full min-w-[44rem] text-left text-xs">
          <thead className="border-b border-black/10 bg-black/[0.03] uppercase tracking-wide text-black/60">
            <tr>
              <th className="px-3 py-2.5 font-semibold">Fecha</th>
              <th className="px-3 py-2.5 font-semibold">Concepto</th>
              <th className="px-3 py-2.5 text-right font-semibold">Cantidad</th>
              <th className="px-3 py-2.5 font-semibold">Delegado</th>
              <th className="px-3 py-2.5 font-semibold">Comprobante</th>
              <th className="px-3 py-2.5 font-semibold">Adquisición equipo</th>
              <th className="px-3 py-2.5 text-right font-semibold">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-black/10">
            {filtered.map((e) => (
              <tr key={e.id} className="align-top hover:bg-black/[0.015]">
                <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-black/70">
                  {e.date ?? "Sin fecha"}
                </td>
                <td className="px-3 py-2.5">
                  <div className="font-semibold text-ams-navy">{e.concept}</div>
                  {e.notes ? (
                    <p className="mt-0.5 max-w-md text-[11px] text-black/70">
                      {e.notes}
                    </p>
                  ) : null}
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right font-semibold tabular-nums">
                  {formatMxnFromCents(e.amountCents)}
                </td>
                <td className="whitespace-nowrap px-3 py-2.5">
                  {e.holderName ?? "—"}
                </td>
                <td className="px-3 py-2.5">
                  {e.receiptUrl ? (
                    <a
                      href={e.receiptUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-ams-navy underline"
                    >
                      {e.receiptLabel || "Ver comprobante"}
                    </a>
                  ) : (
                    <span>{e.receiptLabel ?? "—"}</span>
                  )}
                </td>
                <td className="px-3 py-2.5">
                  {e.equipmentAcquisitionId ? (
                    <Link
                      href={"/admin/equipo/adquisiciones" as Route}
                      className="inline-flex items-center gap-1 text-ams-navy hover:underline"
                    >
                      <Badge variant="secondary" className="text-[10px]">
                        #{e.equipmentAcquisitionId}
                      </Badge>
                      <span className="max-w-xs truncate">
                        {e.acquisitionDescription ?? "Adquisición"}
                      </span>
                    </Link>
                  ) : (
                    <span className="text-black/40">—</span>
                  )}
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right">
                  <div className="inline-flex items-center gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2"
                      onClick={() => openEdit(e)}
                      aria-label={`Editar ${e.concept}`}
                    >
                      <Pencil className="size-3.5" />
                    </Button>
                    <ActionForm action={deleteExpenseAction}>
                      <input type="hidden" name="id" value={e.id} />
                      <Button
                        type="submit"
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-red-700 hover:text-red-800"
                        aria-label={`Eliminar ${e.concept}`}
                        onClick={(ev) => {
                          if (
                            !window.confirm(`¿Eliminar el egreso "${e.concept}"?`)
                          ) {
                            ev.preventDefault();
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
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editing ? "Editar egreso AMS" : "Nuevo egreso AMS"}
            </DialogTitle>
          </DialogHeader>

          <ActionForm
            action={editing ? updateExpenseAction : createExpenseAction}
            onSuccess={() => setDialogOpen(false)}
            className="space-y-4"
          >
            {editing ? (
              <input type="hidden" name="id" value={editing.id} />
            ) : null}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="e-date">Fecha</Label>
                <Input
                  id="e-date"
                  name="date"
                  type="date"
                  defaultValue={editing?.date ?? ""}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="e-amount">Cantidad (MXN) *</Label>
                <Input
                  id="e-amount"
                  name="amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  defaultValue={
                    editing ? (editing.amountCents / 100).toFixed(2) : ""
                  }
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="e-concept">Concepto *</Label>
              <Input
                id="e-concept"
                name="concept"
                required
                defaultValue={editing?.concept ?? ""}
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="e-holder">Delegado</Label>
              <Select
                name="holderUserId"
                defaultValue={editing?.holderUserId ?? NONE}
              >
                <SelectTrigger id="e-holder" className="w-full">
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
              <Label htmlFor="e-acq">Adquisición de equipo (opcional)</Label>
              <Select
                name="equipmentAcquisitionId"
                defaultValue={
                  editing?.equipmentAcquisitionId
                    ? String(editing.equipmentAcquisitionId)
                    : NONE
                }
              >
                <SelectTrigger id="e-acq" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Sin ligar</SelectItem>
                  {acquisitions.map((a) => (
                    <SelectItem key={a.id} value={String(a.id)}>
                      #{a.id} · {a.date} · {a.description}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="e-rcpt-label">Comprobante (nombre)</Label>
                <Input
                  id="e-rcpt-label"
                  name="receiptLabel"
                  defaultValue={editing?.receiptLabel ?? ""}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="e-rcpt-url">Enlace comprobante</Label>
                <Input
                  id="e-rcpt-url"
                  name="receiptUrl"
                  type="url"
                  defaultValue={editing?.receiptUrl ?? ""}
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="e-notes">Comentarios</Label>
              <Textarea
                id="e-notes"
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

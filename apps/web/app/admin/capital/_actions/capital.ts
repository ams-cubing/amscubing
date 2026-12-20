"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";

import { db } from "@workspace/db";
import {
  CapitalError,
  createExpense,
  createSettlement,
  deleteExpense,
  deleteSettlement,
  updateExpense,
  updateSettlement,
} from "@workspace/db/capital";
import type { AmsSettlementStatus } from "@workspace/db/capital-labels";
import {
  ActionError,
  runAction,
  type ActionResult,
} from "@workspace/server/action";
import { log } from "@workspace/server/log";

import { auth } from "@/lib/auth";

async function requireDelegateAction(): Promise<{ userId: string }> {
  const session = await auth.api.getSession({
    headers: await headers(),
    query: { disableCookieCache: true },
  });
  if (!session?.user || session.user.role !== "delegate") {
    throw new ActionError("Solo delegados pueden editar Capital AMS");
  }
  return { userId: session.user.id };
}

function parseOptionalCents(
  raw: FormDataEntryValue | null,
  label: string,
): number | null {
  const s = typeof raw === "string" ? raw.trim().replace(/,/g, "") : "";
  if (!s) return null;
  const n = Number.parseFloat(s);
  if (!Number.isFinite(n)) {
    throw new ActionError(`${label} no es un monto válido`);
  }
  return Math.round(n * 100);
}

function parseOptionalInt(raw: FormDataEntryValue | null): number | null {
  const s = typeof raw === "string" ? raw.trim() : "";
  if (!s) return null;
  const n = Number.parseInt(s, 10);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function parseOptionalString(raw: FormDataEntryValue | null): string | null {
  const s = typeof raw === "string" ? raw.trim() : "";
  return s || null;
}

/** Select values where `"none"` means no choice. */
function parseOptionalChoice(raw: FormDataEntryValue | null): string | null {
  const s = parseOptionalString(raw);
  return s === "none" ? null : s;
}

function revalidateCapital() {
  revalidatePath("/admin/capital");
  revalidatePath("/admin/capital/competencias");
  revalidatePath("/admin/capital/egresos");
}

function parseSettlementFormData(formData: FormData) {
  const competitionName = parseOptionalString(formData.get("competitionName"));
  if (!competitionName) {
    throw new ActionError("El nombre de la competencia es obligatorio");
  }
  const statusRaw = parseOptionalString(formData.get("status"));
  const status: AmsSettlementStatus =
    statusRaw === "pending" ? "pending" : "settled";

  return {
    date: parseOptionalString(formData.get("date")),
    competitionId: parseOptionalInt(formData.get("competitionId")),
    competitionName,
    stateName: parseOptionalString(formData.get("stateName")),
    responsibleName: parseOptionalString(formData.get("responsibleName")),
    responsibleWcaId: parseOptionalString(formData.get("responsibleWcaId")),
    status,
    totalCents: parseOptionalCents(formData.get("total"), "Total"),
    delegateExpensesCents: parseOptionalCents(
      formData.get("delegateExpenses"),
      "Gastos delegatura",
    ),
    wcaDuesCents: parseOptionalCents(formData.get("wcaDues"), "Dues WCA"),
    amsReserveCents: parseOptionalCents(
      formData.get("amsReserve"),
      "Resguardo AMS",
    ),
    otherExpensesCents: parseOptionalCents(
      formData.get("otherExpenses"),
      "Otros gastos",
    ),
    remanenteCents: parseOptionalCents(formData.get("remanente"), "Remanente"),
    remanenteExpiresOn: parseOptionalString(
      formData.get("remanenteExpiresOn"),
    ),
    holderUserId: parseOptionalChoice(formData.get("holderUserId")),
    notes: parseOptionalString(formData.get("notes")),
  };
}

export async function createSettlementAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  return runAction(async () => {
    const access = await requireDelegateAction();
    const input = parseSettlementFormData(formData);
    try {
      const { id } = await createSettlement(db, input, access.userId);
      log.info("capital.settlement.created", {
        id,
        actorUserId: access.userId,
        competitionId: input.competitionId,
      });
      revalidateCapital();
      return { ok: true, message: "Liquidación guardada" };
    } catch (err) {
      if (err instanceof CapitalError) throw new ActionError(err.message);
      throw err;
    }
  });
}

export async function updateSettlementAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  return runAction(async () => {
    const access = await requireDelegateAction();
    const id = parseOptionalInt(formData.get("id"));
    if (!id) throw new ActionError("Liquidación inválida");
    const input = parseSettlementFormData(formData);
    try {
      await updateSettlement(db, id, input);
      log.info("capital.settlement.updated", {
        id,
        actorUserId: access.userId,
        competitionId: input.competitionId,
      });
      revalidateCapital();
      return { ok: true, message: "Liquidación actualizada" };
    } catch (err) {
      if (err instanceof CapitalError) throw new ActionError(err.message);
      throw err;
    }
  });
}

export async function deleteSettlementAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  return runAction(async () => {
    const access = await requireDelegateAction();
    const id = parseOptionalInt(formData.get("id"));
    if (!id) throw new ActionError("Liquidación inválida");
    try {
      await deleteSettlement(db, id);
      log.info("capital.settlement.deleted", {
        id,
        actorUserId: access.userId,
      });
      revalidateCapital();
      return { ok: true, message: "Liquidación eliminada" };
    } catch (err) {
      if (err instanceof CapitalError) throw new ActionError(err.message);
      throw err;
    }
  });
}

function parseExpenseFormData(formData: FormData) {
  const concept = parseOptionalString(formData.get("concept"));
  if (!concept) {
    throw new ActionError("El concepto es obligatorio");
  }
  const amountCents = parseOptionalCents(formData.get("amount"), "Cantidad");
  if (amountCents === null || amountCents <= 0) {
    throw new ActionError("La cantidad debe ser mayor a $0");
  }
  return {
    date: parseOptionalString(formData.get("date")),
    concept,
    amountCents,
    holderUserId: parseOptionalChoice(formData.get("holderUserId")),
    receiptLabel: parseOptionalString(formData.get("receiptLabel")),
    receiptUrl: parseOptionalString(formData.get("receiptUrl")),
    notes: parseOptionalString(formData.get("notes")),
    equipmentAcquisitionId: parseOptionalInt(
      formData.get("equipmentAcquisitionId"),
    ),
  };
}

export async function createExpenseAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  return runAction(async () => {
    const access = await requireDelegateAction();
    const input = parseExpenseFormData(formData);
    try {
      const { id } = await createExpense(db, input, access.userId);
      log.info("capital.expense.created", {
        id,
        actorUserId: access.userId,
        equipmentAcquisitionId: input.equipmentAcquisitionId,
      });
      revalidateCapital();
      return { ok: true, message: "Egreso guardado" };
    } catch (err) {
      if (err instanceof CapitalError) throw new ActionError(err.message);
      throw err;
    }
  });
}

export async function updateExpenseAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  return runAction(async () => {
    const access = await requireDelegateAction();
    const id = parseOptionalInt(formData.get("id"));
    if (!id) throw new ActionError("Egreso inválido");
    const input = parseExpenseFormData(formData);
    try {
      await updateExpense(db, id, input);
      log.info("capital.expense.updated", {
        id,
        actorUserId: access.userId,
        equipmentAcquisitionId: input.equipmentAcquisitionId,
      });
      revalidateCapital();
      return { ok: true, message: "Egreso actualizado" };
    } catch (err) {
      if (err instanceof CapitalError) throw new ActionError(err.message);
      throw err;
    }
  });
}

export async function deleteExpenseAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  return runAction(async () => {
    const access = await requireDelegateAction();
    const id = parseOptionalInt(formData.get("id"));
    if (!id) throw new ActionError("Egreso inválido");
    try {
      await deleteExpense(db, id);
      log.info("capital.expense.deleted", {
        id,
        actorUserId: access.userId,
      });
      revalidateCapital();
      return { ok: true, message: "Egreso eliminado" };
    } catch (err) {
      if (err instanceof CapitalError) throw new ActionError(err.message);
      throw err;
    }
  });
}

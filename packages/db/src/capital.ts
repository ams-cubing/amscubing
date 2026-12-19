import { and, desc, eq, inArray, isNotNull, ne } from "drizzle-orm";

import type { db as rootDb } from "./index";
import {
  computeCapitalSummary,
  computeExpiredRemanenteKeys,
  getMexicoTodayIso,
  resolveRemanenteExpiresOn,
  settlementGroupKey,
  type AmsSettlementStatus,
  type CapitalSummary,
} from "./capital-labels";
import { user } from "./schema/auth";
import { competitionBudgetLines, competitionBudgets } from "./schema/budget";
import { amsCompetitionSettlements, amsExpenses } from "./schema/capital";
import { competitionOrganizers, competitions } from "./schema/competitions";
import { equipmentAcquisitions } from "./schema/equipment";

type DbOrTx = Pick<typeof rootDb, "select" | "insert" | "update" | "delete">;

export class CapitalError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CapitalError";
  }
}

export type SettlementListRow = {
  id: number;
  date: string | null;
  competitionId: number | null;
  linkedCompetitionName: string | null;
  budgetId: number | null;
  budgetStatus: string | null;
  competitionName: string;
  stateName: string | null;
  responsibleName: string | null;
  responsibleWcaId: string | null;
  responsibleUserId: string | null;
  status: AmsSettlementStatus;
  totalCents: number | null;
  delegateExpensesCents: number | null;
  wcaDuesCents: number | null;
  amsReserveCents: number | null;
  otherExpensesCents: number | null;
  remanenteCents: number | null;
  remanenteExpiresOn: string | null;
  holderUserId: string | null;
  holderName: string | null;
  holderWcaId: string | null;
  notes: string | null;
  isExpiredRemanente: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export type ExpenseListRow = {
  id: number;
  date: string | null;
  concept: string;
  amountCents: number;
  holderUserId: string | null;
  holderName: string | null;
  holderWcaId: string | null;
  receiptLabel: string | null;
  receiptUrl: string | null;
  notes: string | null;
  equipmentAcquisitionId: number | null;
  acquisitionDescription: string | null;
  acquisitionDate: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type AvailableRemanenteOption = {
  sourceSettlementId: number;
  competitionId: number | null;
  competitionName: string;
  responsibleName: string | null;
  responsibleWcaId: string | null;
  responsibleUserId: string | null;
  ownedByCompetitionLead: boolean;
  holderUserId: string | null;
  holderName: string | null;
  netRemanenteCents: number;
  committedInOtherBudgetsCents: number;
  availableCents: number;
  remanenteExpiresOn: string | null;
};

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function assertIsoDateOrNull(
  value: string | null | undefined,
  label: string,
): string | null {
  const trimmed = value?.trim() || "";
  if (!trimmed) return null;
  if (!ISO_DATE_RE.test(trimmed)) {
    throw new CapitalError(`${label} inválida (usa AAAA-MM-DD)`);
  }
  return trimmed;
}

function assertIntOrNull(
  value: number | null | undefined,
  label: string,
): number | null {
  if (value === null || value === undefined) return null;
  if (!Number.isInteger(value)) {
    throw new CapitalError(`${label} debe ser un monto entero en centavos`);
  }
  return value;
}

export async function listSettlements(
  dbx: DbOrTx,
): Promise<SettlementListRow[]> {
  const rows = await dbx
    .select({
      id: amsCompetitionSettlements.id,
      date: amsCompetitionSettlements.date,
      competitionId: amsCompetitionSettlements.competitionId,
      linkedCompetitionName: competitions.name,
      budgetId: amsCompetitionSettlements.budgetId,
      budgetStatus: competitionBudgets.status,
      competitionName: amsCompetitionSettlements.competitionName,
      stateName: amsCompetitionSettlements.stateName,
      responsibleName: amsCompetitionSettlements.responsibleName,
      responsibleWcaId: amsCompetitionSettlements.responsibleWcaId,
      responsibleUserId: amsCompetitionSettlements.responsibleUserId,
      status: amsCompetitionSettlements.status,
      totalCents: amsCompetitionSettlements.totalCents,
      delegateExpensesCents: amsCompetitionSettlements.delegateExpensesCents,
      wcaDuesCents: amsCompetitionSettlements.wcaDuesCents,
      amsReserveCents: amsCompetitionSettlements.amsReserveCents,
      otherExpensesCents: amsCompetitionSettlements.otherExpensesCents,
      remanenteCents: amsCompetitionSettlements.remanenteCents,
      remanenteExpiresOn: amsCompetitionSettlements.remanenteExpiresOn,
      competitionEndDate: competitions.endDate,
      holderUserId: amsCompetitionSettlements.holderUserId,
      holderName: user.name,
      holderWcaId: user.wcaId,
      notes: amsCompetitionSettlements.notes,
      createdAt: amsCompetitionSettlements.createdAt,
      updatedAt: amsCompetitionSettlements.updatedAt,
    })
    .from(amsCompetitionSettlements)
    .leftJoin(
      competitions,
      eq(competitions.id, amsCompetitionSettlements.competitionId),
    )
    .leftJoin(
      competitionBudgets,
      eq(competitionBudgets.id, amsCompetitionSettlements.budgetId),
    )
    .leftJoin(user, eq(user.id, amsCompetitionSettlements.holderUserId))
    .orderBy(
      desc(amsCompetitionSettlements.date),
      desc(amsCompetitionSettlements.id),
    );

  const resolvedRows = rows.map(({ competitionEndDate, ...row }) => ({
    ...row,
    remanenteExpiresOn:
      (row.remanenteCents ?? 0) > 0
        ? resolveRemanenteExpiresOn({
            remanenteExpiresOn: row.remanenteExpiresOn,
            competitionEndDate,
            settlementDate: row.date,
          })
        : row.remanenteExpiresOn,
  }));

  const expiredKeys = computeExpiredRemanenteKeys(resolvedRows);

  return resolvedRows.map((row) => ({
    ...row,
    isExpiredRemanente:
      row.status === "settled" &&
      (row.remanenteCents ?? 0) > 0 &&
      expiredKeys.has(settlementGroupKey(row)),
  }));
}

export async function listExpenses(dbx: DbOrTx): Promise<ExpenseListRow[]> {
  return dbx
    .select({
      id: amsExpenses.id,
      date: amsExpenses.date,
      concept: amsExpenses.concept,
      amountCents: amsExpenses.amountCents,
      holderUserId: amsExpenses.holderUserId,
      holderName: user.name,
      holderWcaId: user.wcaId,
      receiptLabel: amsExpenses.receiptLabel,
      receiptUrl: amsExpenses.receiptUrl,
      notes: amsExpenses.notes,
      equipmentAcquisitionId: amsExpenses.equipmentAcquisitionId,
      acquisitionDescription: equipmentAcquisitions.description,
      acquisitionDate: equipmentAcquisitions.date,
      createdAt: amsExpenses.createdAt,
      updatedAt: amsExpenses.updatedAt,
    })
    .from(amsExpenses)
    .leftJoin(user, eq(user.id, amsExpenses.holderUserId))
    .leftJoin(
      equipmentAcquisitions,
      eq(equipmentAcquisitions.id, amsExpenses.equipmentAcquisitionId),
    )
    .orderBy(desc(amsExpenses.date), desc(amsExpenses.id));
}

export async function getCapitalSummary(dbx: DbOrTx): Promise<CapitalSummary> {
  const [settlements, expenses] = await Promise.all([
    dbx
      .select({
        status: amsCompetitionSettlements.status,
        holderUserId: amsCompetitionSettlements.holderUserId,
        holderName: user.name,
        holderWcaId: user.wcaId,
        amsReserveCents: amsCompetitionSettlements.amsReserveCents,
        remanenteCents: amsCompetitionSettlements.remanenteCents,
      })
      .from(amsCompetitionSettlements)
      .leftJoin(user, eq(user.id, amsCompetitionSettlements.holderUserId)),
    dbx
      .select({
        holderUserId: amsExpenses.holderUserId,
        holderName: user.name,
        holderWcaId: user.wcaId,
        amountCents: amsExpenses.amountCents,
      })
      .from(amsExpenses)
      .leftJoin(user, eq(user.id, amsExpenses.holderUserId)),
  ]);

  return computeCapitalSummary(settlements, expenses);
}

export async function getSettlementForCompetition(
  dbx: DbOrTx,
  competitionId: number,
): Promise<SettlementListRow[]> {
  const rows = await dbx
    .select({
      id: amsCompetitionSettlements.id,
      date: amsCompetitionSettlements.date,
      competitionId: amsCompetitionSettlements.competitionId,
      linkedCompetitionName: competitions.name,
      budgetId: amsCompetitionSettlements.budgetId,
      budgetStatus: competitionBudgets.status,
      competitionName: amsCompetitionSettlements.competitionName,
      stateName: amsCompetitionSettlements.stateName,
      responsibleName: amsCompetitionSettlements.responsibleName,
      responsibleWcaId: amsCompetitionSettlements.responsibleWcaId,
      responsibleUserId: amsCompetitionSettlements.responsibleUserId,
      status: amsCompetitionSettlements.status,
      totalCents: amsCompetitionSettlements.totalCents,
      delegateExpensesCents: amsCompetitionSettlements.delegateExpensesCents,
      wcaDuesCents: amsCompetitionSettlements.wcaDuesCents,
      amsReserveCents: amsCompetitionSettlements.amsReserveCents,
      otherExpensesCents: amsCompetitionSettlements.otherExpensesCents,
      remanenteCents: amsCompetitionSettlements.remanenteCents,
      remanenteExpiresOn: amsCompetitionSettlements.remanenteExpiresOn,
      competitionEndDate: competitions.endDate,
      holderUserId: amsCompetitionSettlements.holderUserId,
      holderName: user.name,
      holderWcaId: user.wcaId,
      notes: amsCompetitionSettlements.notes,
      createdAt: amsCompetitionSettlements.createdAt,
      updatedAt: amsCompetitionSettlements.updatedAt,
    })
    .from(amsCompetitionSettlements)
    .leftJoin(
      competitions,
      eq(competitions.id, amsCompetitionSettlements.competitionId),
    )
    .leftJoin(
      competitionBudgets,
      eq(competitionBudgets.id, amsCompetitionSettlements.budgetId),
    )
    .leftJoin(user, eq(user.id, amsCompetitionSettlements.holderUserId))
    .where(eq(amsCompetitionSettlements.competitionId, competitionId))
    .orderBy(
      desc(amsCompetitionSettlements.date),
      desc(amsCompetitionSettlements.id),
    );

  const resolvedRows = rows.map(({ competitionEndDate, ...row }) => ({
    ...row,
    remanenteExpiresOn:
      (row.remanenteCents ?? 0) > 0
        ? resolveRemanenteExpiresOn({
            remanenteExpiresOn: row.remanenteExpiresOn,
            competitionEndDate,
            settlementDate: row.date,
          })
        : row.remanenteExpiresOn,
  }));

  const expiredKeys = computeExpiredRemanenteKeys(resolvedRows);
  return resolvedRows.map((row) => ({
    ...row,
    isExpiredRemanente:
      row.status === "settled" &&
      (row.remanenteCents ?? 0) > 0 &&
      expiredKeys.has(settlementGroupKey(row)),
  }));
}

export type SettlementMutationInput = {
  date?: string | null;
  competitionId?: number | null;
  budgetId?: number | null;
  competitionName: string;
  stateName?: string | null;
  responsibleName?: string | null;
  responsibleWcaId?: string | null;
  responsibleUserId?: string | null;
  status?: AmsSettlementStatus;
  totalCents?: number | null;
  delegateExpensesCents?: number | null;
  wcaDuesCents?: number | null;
  amsReserveCents?: number | null;
  otherExpensesCents?: number | null;
  remanenteCents?: number | null;
  remanenteExpiresOn?: string | null;
  holderUserId?: string | null;
  notes?: string | null;
};

async function resolveLeadOrganizerForCompetition(
  dbx: DbOrTx,
  competitionId: number | null,
): Promise<{
  userId: string;
  name: string;
  wcaId: string | null;
} | null> {
  if (!competitionId) return null;
  const [lead] = await dbx
    .select({
      userId: competitionOrganizers.organizerUserId,
      name: user.name,
      wcaId: user.wcaId,
    })
    .from(competitionOrganizers)
    .innerJoin(user, eq(user.id, competitionOrganizers.organizerUserId))
    .where(
      and(
        eq(competitionOrganizers.competitionId, competitionId),
        eq(competitionOrganizers.isPrimary, true),
      ),
    )
    .limit(1);
  return lead ?? null;
}

async function resolveResponsibleUserId(
  dbx: DbOrTx,
  explicitUserId: string | null | undefined,
  wcaId: string | null | undefined,
): Promise<string | null> {
  if (explicitUserId) return explicitUserId;
  const cleanWca = wcaId?.trim().toUpperCase();
  if (!cleanWca) return null;
  const [found] = await dbx
    .select({ id: user.id })
    .from(user)
    .where(eq(user.wcaId, cleanWca))
    .limit(1);
  return found?.id ?? null;
}

async function resolveBudgetIdForCompetition(
  dbx: DbOrTx,
  competitionId: number | null,
  explicitBudgetId: number | null | undefined,
): Promise<number | null> {
  if (explicitBudgetId !== undefined) return explicitBudgetId;
  if (!competitionId) return null;
  const [found] = await dbx
    .select({ id: competitionBudgets.id })
    .from(competitionBudgets)
    .where(eq(competitionBudgets.competitionId, competitionId))
    .limit(1);
  return found?.id ?? null;
}

async function resolveCompetitionEndDate(
  dbx: DbOrTx,
  competitionId: number | null,
): Promise<string | null> {
  if (competitionId === null) return null;
  const [found] = await dbx
    .select({ endDate: competitions.endDate })
    .from(competitions)
    .where(eq(competitions.id, competitionId))
    .limit(1);
  return found?.endDate ?? null;
}

export async function createSettlement(
  dbx: DbOrTx,
  input: SettlementMutationInput,
  actorUserId: string,
): Promise<{ id: number }> {
  const competitionName = input.competitionName.trim();
  if (!competitionName) {
    throw new CapitalError("El nombre de la competencia es obligatorio");
  }

  const date = assertIsoDateOrNull(input.date, "Fecha");
  const explicitExpiresOn = assertIsoDateOrNull(
    input.remanenteExpiresOn,
    "Fecha de vencimiento",
  );
  const status: AmsSettlementStatus = input.status ?? "settled";
  const competitionId = input.competitionId ?? null;
  const remanenteCents = assertIntOrNull(input.remanenteCents, "Remanente");
  const competitionEndDate =
    !explicitExpiresOn && remanenteCents !== null && remanenteCents > 0
      ? await resolveCompetitionEndDate(dbx, competitionId)
      : null;
  const remanenteExpiresOn =
    remanenteCents !== null && remanenteCents > 0
      ? resolveRemanenteExpiresOn({
          remanenteExpiresOn: explicitExpiresOn,
          competitionEndDate,
          settlementDate: date,
        })
      : explicitExpiresOn;
  const budgetId = await resolveBudgetIdForCompetition(
    dbx,
    competitionId,
    input.budgetId,
  );
  const lead = await resolveLeadOrganizerForCompetition(dbx, competitionId);
  const responsibleName = input.responsibleName?.trim() || lead?.name || null;
  const responsibleWcaId =
    input.responsibleWcaId?.trim().toUpperCase() ||
    lead?.wcaId?.trim().toUpperCase() ||
    null;
  const responsibleUserId = await resolveResponsibleUserId(
    dbx,
    input.responsibleUserId ?? (!input.responsibleWcaId ? lead?.userId : null),
    responsibleWcaId,
  );

  const [inserted] = await dbx
    .insert(amsCompetitionSettlements)
    .values({
      date,
      competitionId,
      budgetId,
      competitionName,
      stateName: input.stateName?.trim() || null,
      responsibleName,
      responsibleWcaId,
      responsibleUserId,
      status,
      totalCents: assertIntOrNull(input.totalCents, "Total"),
      delegateExpensesCents: assertIntOrNull(
        input.delegateExpensesCents,
        "Gastos de delegatura",
      ),
      wcaDuesCents: assertIntOrNull(input.wcaDuesCents, "Dues WCA"),
      amsReserveCents: assertIntOrNull(input.amsReserveCents, "Resguardo AMS"),
      otherExpensesCents: assertIntOrNull(
        input.otherExpensesCents,
        "Otros gastos",
      ),
      remanenteCents,
      remanenteExpiresOn,
      holderUserId: input.holderUserId || null,
      notes: input.notes?.trim() || null,
      createdByUserId: actorUserId,
    })
    .returning({ id: amsCompetitionSettlements.id });

  if (!inserted) {
    throw new CapitalError("No se pudo guardar la liquidación");
  }
  return inserted;
}

export async function updateSettlement(
  dbx: DbOrTx,
  id: number,
  input: SettlementMutationInput,
): Promise<void> {
  const competitionName = input.competitionName.trim();
  if (!competitionName) {
    throw new CapitalError("El nombre de la competencia es obligatorio");
  }

  const date = assertIsoDateOrNull(input.date, "Fecha");
  const explicitExpiresOn = assertIsoDateOrNull(
    input.remanenteExpiresOn,
    "Fecha de vencimiento",
  );
  const status: AmsSettlementStatus = input.status ?? "settled";
  const competitionId = input.competitionId ?? null;
  const remanenteCents = assertIntOrNull(input.remanenteCents, "Remanente");
  const competitionEndDate =
    !explicitExpiresOn && remanenteCents !== null && remanenteCents > 0
      ? await resolveCompetitionEndDate(dbx, competitionId)
      : null;
  const remanenteExpiresOn =
    remanenteCents !== null && remanenteCents > 0
      ? resolveRemanenteExpiresOn({
          remanenteExpiresOn: explicitExpiresOn,
          competitionEndDate,
          settlementDate: date,
        })
      : explicitExpiresOn;
  const budgetId = await resolveBudgetIdForCompetition(
    dbx,
    competitionId,
    input.budgetId,
  );
  const responsibleWcaId = input.responsibleWcaId?.trim().toUpperCase() || null;
  const responsibleUserId = await resolveResponsibleUserId(
    dbx,
    input.responsibleUserId,
    responsibleWcaId,
  );

  const [updated] = await dbx
    .update(amsCompetitionSettlements)
    .set({
      date,
      competitionId,
      budgetId,
      competitionName,
      stateName: input.stateName?.trim() || null,
      responsibleName: input.responsibleName?.trim() || null,
      responsibleWcaId,
      responsibleUserId,
      status,
      totalCents: assertIntOrNull(input.totalCents, "Total"),
      delegateExpensesCents: assertIntOrNull(
        input.delegateExpensesCents,
        "Gastos de delegatura",
      ),
      wcaDuesCents: assertIntOrNull(input.wcaDuesCents, "Dues WCA"),
      amsReserveCents: assertIntOrNull(input.amsReserveCents, "Resguardo AMS"),
      otherExpensesCents: assertIntOrNull(
        input.otherExpensesCents,
        "Otros gastos",
      ),
      remanenteCents,
      remanenteExpiresOn,
      holderUserId: input.holderUserId || null,
      notes: input.notes?.trim() || null,
      updatedAt: new Date(),
    })
    .where(eq(amsCompetitionSettlements.id, id))
    .returning({ id: amsCompetitionSettlements.id });

  if (!updated) {
    throw new CapitalError("No se encontró la liquidación");
  }
}

export async function deleteSettlement(dbx: DbOrTx, id: number): Promise<void> {
  const [deleted] = await dbx
    .delete(amsCompetitionSettlements)
    .where(eq(amsCompetitionSettlements.id, id))
    .returning({ id: amsCompetitionSettlements.id });
  if (!deleted) {
    throw new CapitalError("No se encontró la liquidación");
  }
}

export type ExpenseMutationInput = {
  date?: string | null;
  concept: string;
  amountCents: number;
  holderUserId?: string | null;
  receiptLabel?: string | null;
  receiptUrl?: string | null;
  notes?: string | null;
  equipmentAcquisitionId?: number | null;
};

export async function createExpense(
  dbx: DbOrTx,
  input: ExpenseMutationInput,
  actorUserId: string,
): Promise<{ id: number }> {
  const concept = input.concept.trim();
  if (!concept) {
    throw new CapitalError("El concepto del egreso es obligatorio");
  }
  if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) {
    throw new CapitalError("El monto del egreso debe ser mayor a $0");
  }
  const date = assertIsoDateOrNull(input.date, "Fecha");

  const [inserted] = await dbx
    .insert(amsExpenses)
    .values({
      date,
      concept,
      amountCents: input.amountCents,
      holderUserId: input.holderUserId || null,
      receiptLabel: input.receiptLabel?.trim() || null,
      receiptUrl: input.receiptUrl?.trim() || null,
      notes: input.notes?.trim() || null,
      equipmentAcquisitionId: input.equipmentAcquisitionId ?? null,
      createdByUserId: actorUserId,
    })
    .returning({ id: amsExpenses.id });

  if (!inserted) {
    throw new CapitalError("No se pudo guardar el egreso");
  }
  return inserted;
}

export async function updateExpense(
  dbx: DbOrTx,
  id: number,
  input: ExpenseMutationInput,
): Promise<void> {
  const concept = input.concept.trim();
  if (!concept) {
    throw new CapitalError("El concepto del egreso es obligatorio");
  }
  if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) {
    throw new CapitalError("El monto del egreso debe ser mayor a $0");
  }
  const date = assertIsoDateOrNull(input.date, "Fecha");

  const [updated] = await dbx
    .update(amsExpenses)
    .set({
      date,
      concept,
      amountCents: input.amountCents,
      holderUserId: input.holderUserId || null,
      receiptLabel: input.receiptLabel?.trim() || null,
      receiptUrl: input.receiptUrl?.trim() || null,
      notes: input.notes?.trim() || null,
      equipmentAcquisitionId: input.equipmentAcquisitionId ?? null,
      updatedAt: new Date(),
    })
    .where(eq(amsExpenses.id, id))
    .returning({ id: amsExpenses.id });

  if (!updated) {
    throw new CapitalError("No se encontró el egreso");
  }
}

export async function deleteExpense(dbx: DbOrTx, id: number): Promise<void> {
  const [deleted] = await dbx
    .delete(amsExpenses)
    .where(eq(amsExpenses.id, id))
    .returning({ id: amsExpenses.id });
  if (!deleted) {
    throw new CapitalError("No se encontró el egreso");
  }
}

/**
 * Lists all non-expired positive remanentes available to apply to
 * `competitionId`, flagging whether each belongs to the competition's lead
 * organizer (auto-approved) or to another organizer (requires their approval).
 * With `viewerUserId`, only remanentes from competitions the viewer organized
 * (or is responsible for) are returned.
 */
export async function getAvailableRemanentesForCompetition(
  dbx: DbOrTx,
  competitionId: number,
  filters: { viewerUserId?: string; todayIso?: string } = {},
): Promise<AvailableRemanenteOption[]> {
  const todayIso = filters.todayIso ?? getMexicoTodayIso();
  const leadOrganizers = await dbx
    .select({
      userId: competitionOrganizers.organizerUserId,
      wcaId: user.wcaId,
    })
    .from(competitionOrganizers)
    .innerJoin(user, eq(user.id, competitionOrganizers.organizerUserId))
    .where(
      and(
        eq(competitionOrganizers.competitionId, competitionId),
        eq(competitionOrganizers.isPrimary, true),
      ),
    );

  const leadUserIds = new Set(leadOrganizers.map((o) => o.userId));
  const leadWcaIds = new Set(
    leadOrganizers
      .map((o) => o.wcaId?.trim().toUpperCase())
      .filter((w): w is string => Boolean(w)),
  );

  const rows = await dbx
    .select({
      id: amsCompetitionSettlements.id,
      date: amsCompetitionSettlements.date,
      competitionId: amsCompetitionSettlements.competitionId,
      competitionEndDate: competitions.endDate,
      competitionName: amsCompetitionSettlements.competitionName,
      responsibleName: amsCompetitionSettlements.responsibleName,
      responsibleWcaId: amsCompetitionSettlements.responsibleWcaId,
      responsibleUserId: amsCompetitionSettlements.responsibleUserId,
      holderUserId: amsCompetitionSettlements.holderUserId,
      holderName: user.name,
      status: amsCompetitionSettlements.status,
      remanenteCents: amsCompetitionSettlements.remanenteCents,
      remanenteExpiresOn: amsCompetitionSettlements.remanenteExpiresOn,
    })
    .from(amsCompetitionSettlements)
    .leftJoin(
      competitions,
      eq(competitions.id, amsCompetitionSettlements.competitionId),
    )
    .leftJoin(user, eq(user.id, amsCompetitionSettlements.holderUserId))
    .where(eq(amsCompetitionSettlements.status, "settled"));

  if (rows.length === 0) return [];

  // Group by source competition so negative adjustments offset the original row.
  type Group = {
    sourceSettlementId: number;
    competitionId: number | null;
    competitionName: string;
    responsibleName: string | null;
    responsibleWcaId: string | null;
    responsibleUserId: string | null;
    holderUserId: string | null;
    holderName: string | null;
    netRemanenteCents: number;
    remanenteExpiresOn: string | null;
    allSettlementIds: number[];
  };

  const groups = new Map<string, Group>();
  for (const r of rows) {
    const key = settlementGroupKey(r);
    const amount = r.remanenteCents ?? 0;
    const effectiveExpiresOn =
      amount > 0
        ? resolveRemanenteExpiresOn({
            remanenteExpiresOn: r.remanenteExpiresOn,
            competitionEndDate: r.competitionEndDate,
            settlementDate: r.date,
          })
        : r.remanenteExpiresOn;
    let g = groups.get(key);
    if (!g) {
      g = {
        sourceSettlementId: r.id,
        competitionId: r.competitionId,
        competitionName: r.competitionName,
        responsibleName: r.responsibleName,
        responsibleWcaId: r.responsibleWcaId,
        responsibleUserId: r.responsibleUserId,
        holderUserId: r.holderUserId,
        holderName: r.holderName,
        netRemanenteCents: 0,
        remanenteExpiresOn: effectiveExpiresOn,
        allSettlementIds: [],
      };
      groups.set(key, g);
    }
    g.netRemanenteCents += amount;
    g.allSettlementIds.push(r.id);
    if (amount > 0) {
      g.sourceSettlementId = r.id;
      if (r.responsibleUserId) g.responsibleUserId = r.responsibleUserId;
      if (r.responsibleWcaId) g.responsibleWcaId = r.responsibleWcaId;
      if (r.responsibleName) g.responsibleName = r.responsibleName;
      if (r.holderUserId) {
        g.holderUserId = r.holderUserId;
        g.holderName = r.holderName;
      }
    }
    if (
      effectiveExpiresOn &&
      (!g.remanenteExpiresOn || effectiveExpiresOn > g.remanenteExpiresOn)
    ) {
      g.remanenteExpiresOn = effectiveExpiresOn;
    }
  }

  // Filter to positive, non-expired groups (and not this same competition).
  let isViewerRemanente: (g: Group) => boolean = () => true;
  if (filters.viewerUserId) {
    const viewerUserId = filters.viewerUserId;
    const [viewer] = await dbx
      .select({ wcaId: user.wcaId })
      .from(user)
      .where(eq(user.id, viewerUserId))
      .limit(1);
    const viewerWcaId = viewer?.wcaId?.trim().toUpperCase() ?? null;
    const organizedRows = await dbx
      .select({ competitionId: competitionOrganizers.competitionId })
      .from(competitionOrganizers)
      .where(eq(competitionOrganizers.organizerUserId, viewerUserId));
    const organizedIds = new Set(organizedRows.map((r) => r.competitionId));
    isViewerRemanente = (g) =>
      (g.competitionId !== null && organizedIds.has(g.competitionId)) ||
      g.responsibleUserId === viewerUserId ||
      (viewerWcaId !== null &&
        g.responsibleWcaId?.trim().toUpperCase() === viewerWcaId);
  }

  const eligible = [...groups.values()].filter(
    (g) =>
      g.netRemanenteCents > 0 &&
      g.competitionId !== competitionId &&
      (!g.remanenteExpiresOn || g.remanenteExpiresOn >= todayIso) &&
      isViewerRemanente(g),
  );
  if (eligible.length === 0) return [];

  const allIds = eligible.flatMap((g) => g.allSettlementIds);
  const committedRows = await dbx
    .select({
      sourceSettlementId: competitionBudgetLines.sourceSettlementId,
      expectedCents: competitionBudgetLines.expectedCents,
      actualCents: competitionBudgetLines.actualCents,
      spendStatus: competitionBudgetLines.spendStatus,
    })
    .from(competitionBudgetLines)
    .innerJoin(
      competitionBudgets,
      eq(competitionBudgets.id, competitionBudgetLines.budgetId),
    )
    .where(
      and(
        isNotNull(competitionBudgetLines.sourceSettlementId),
        inArray(competitionBudgetLines.sourceSettlementId, allIds),
        ne(competitionBudgets.competitionId, competitionId),
      ),
    );

  const committedBySettlementId = new Map<number, number>();
  for (const row of committedRows) {
    if (!row.sourceSettlementId || row.spendStatus === "rejected") continue;
    const used = row.actualCents ?? row.expectedCents;
    committedBySettlementId.set(
      row.sourceSettlementId,
      (committedBySettlementId.get(row.sourceSettlementId) ?? 0) + used,
    );
  }

  const options: AvailableRemanenteOption[] = [];
  for (const g of eligible) {
    const committed = g.allSettlementIds.reduce(
      (sum, id) => sum + (committedBySettlementId.get(id) ?? 0),
      0,
    );
    const availableCents = Math.max(0, g.netRemanenteCents - committed);
    if (availableCents <= 0) continue;
    const ownedByCompetitionLead =
      (g.responsibleUserId !== null && leadUserIds.has(g.responsibleUserId)) ||
      (g.responsibleWcaId !== null &&
        leadWcaIds.has(g.responsibleWcaId.trim().toUpperCase()));
    options.push({
      sourceSettlementId: g.sourceSettlementId,
      competitionId: g.competitionId,
      competitionName: g.competitionName,
      responsibleName: g.responsibleName,
      responsibleWcaId: g.responsibleWcaId,
      responsibleUserId: g.responsibleUserId,
      ownedByCompetitionLead,
      holderUserId: g.holderUserId,
      holderName: g.holderName,
      netRemanenteCents: g.netRemanenteCents,
      committedInOtherBudgetsCents: committed,
      availableCents,
      remanenteExpiresOn: g.remanenteExpiresOn,
    });
  }

  options.sort((a, b) => {
    if (a.ownedByCompetitionLead !== b.ownedByCompetitionLead) {
      return a.ownedByCompetitionLead ? -1 : 1;
    }
    const ea = a.remanenteExpiresOn ?? "9999-12-31";
    const eb = b.remanenteExpiresOn ?? "9999-12-31";
    return ea.localeCompare(eb);
  });

  return options;
}

export type ResponsibleRemanenteUsage = {
  budgetCompetitionName: string;
  spendStatus: (typeof competitionBudgetLines.$inferSelect)["spendStatus"];
  amountCents: number;
};

export type ResponsibleRemanente = {
  sourceCompetitionName: string;
  sourceCompetitionDate: string | null;
  holderName: string | null;
  netRemanenteCents: number;
  committedCents: number;
  availableCents: number;
  expiresOn: string | null;
  expired: boolean;
  usages: ResponsibleRemanenteUsage[];
};

/**
 * Remanentes where the user is the responsible organizer (lead organizer of
 * the source competition), with balance, expiry and where they were applied.
 * Read-only view for the account page.
 */
export async function listResponsibleRemanentes(
  dbx: DbOrTx,
  input: { userId: string; wcaId: string | null; todayIso?: string },
): Promise<ResponsibleRemanente[]> {
  const todayIso = input.todayIso ?? getMexicoTodayIso();
  const myWca = input.wcaId?.trim().toUpperCase() ?? null;

  const rows = await dbx
    .select({
      id: amsCompetitionSettlements.id,
      date: amsCompetitionSettlements.date,
      competitionId: amsCompetitionSettlements.competitionId,
      competitionEndDate: competitions.endDate,
      competitionName: amsCompetitionSettlements.competitionName,
      responsibleUserId: amsCompetitionSettlements.responsibleUserId,
      responsibleWcaId: amsCompetitionSettlements.responsibleWcaId,
      holderName: user.name,
      remanenteCents: amsCompetitionSettlements.remanenteCents,
      remanenteExpiresOn: amsCompetitionSettlements.remanenteExpiresOn,
    })
    .from(amsCompetitionSettlements)
    .leftJoin(
      competitions,
      eq(competitions.id, amsCompetitionSettlements.competitionId),
    )
    .leftJoin(user, eq(user.id, amsCompetitionSettlements.holderUserId))
    .where(eq(amsCompetitionSettlements.status, "settled"));

  type Group = {
    ids: number[];
    sourceCompetitionName: string;
    sourceCompetitionDate: string | null;
    holderName: string | null;
    netCents: number;
    expiresOn: string | null;
    mine: boolean;
  };
  const groups = new Map<string, Group>();
  for (const r of rows) {
    const key = settlementGroupKey(r);
    const effectiveExpiresOn =
      (r.remanenteCents ?? 0) > 0
        ? resolveRemanenteExpiresOn({
            remanenteExpiresOn: r.remanenteExpiresOn,
            competitionEndDate: r.competitionEndDate,
            settlementDate: r.date,
          })
        : r.remanenteExpiresOn;
    let g = groups.get(key);
    if (!g) {
      g = {
        ids: [],
        sourceCompetitionName: r.competitionName,
        sourceCompetitionDate: r.date,
        holderName: r.holderName,
        netCents: 0,
        expiresOn: effectiveExpiresOn,
        mine: false,
      };
      groups.set(key, g);
    }
    g.ids.push(r.id);
    g.netCents += r.remanenteCents ?? 0;
    if ((r.remanenteCents ?? 0) > 0) {
      g.sourceCompetitionName = r.competitionName;
      if (r.holderName) g.holderName = r.holderName;
    }
    if (!g.sourceCompetitionDate && r.date) g.sourceCompetitionDate = r.date;
    if (
      effectiveExpiresOn &&
      (!g.expiresOn || effectiveExpiresOn > g.expiresOn)
    ) {
      g.expiresOn = effectiveExpiresOn;
    }
    if (
      r.responsibleUserId === input.userId ||
      (myWca !== null && r.responsibleWcaId?.trim().toUpperCase() === myWca)
    ) {
      g.mine = true;
    }
  }

  const mine = [...groups.values()].filter((g) => g.mine && g.netCents > 0);
  if (mine.length === 0) return [];

  const allIds = mine.flatMap((g) => g.ids);
  const usageRows = await dbx
    .select({
      sourceSettlementId: competitionBudgetLines.sourceSettlementId,
      expectedCents: competitionBudgetLines.expectedCents,
      actualCents: competitionBudgetLines.actualCents,
      spendStatus: competitionBudgetLines.spendStatus,
      budgetCompetitionName: competitions.name,
    })
    .from(competitionBudgetLines)
    .innerJoin(
      competitionBudgets,
      eq(competitionBudgets.id, competitionBudgetLines.budgetId),
    )
    .leftJoin(
      competitions,
      eq(competitions.id, competitionBudgets.competitionId),
    )
    .where(inArray(competitionBudgetLines.sourceSettlementId, allIds));

  const usagesBySettlementId = new Map<number, typeof usageRows>();
  for (const u of usageRows) {
    if (!u.sourceSettlementId) continue;
    const list = usagesBySettlementId.get(u.sourceSettlementId) ?? [];
    list.push(u);
    usagesBySettlementId.set(u.sourceSettlementId, list);
  }

  const result: ResponsibleRemanente[] = mine.map((g) => {
    const usages = g.ids.flatMap((id) => usagesBySettlementId.get(id) ?? []);
    const committedCents = usages
      .filter((u) => u.spendStatus !== "rejected")
      .reduce((sum, u) => sum + (u.actualCents ?? u.expectedCents), 0);
    const expired = Boolean(g.expiresOn && g.expiresOn < todayIso);
    const availableCents = expired
      ? 0
      : Math.max(0, g.netCents - committedCents);
    return {
      sourceCompetitionName: g.sourceCompetitionName,
      sourceCompetitionDate: g.sourceCompetitionDate,
      holderName: g.holderName,
      netRemanenteCents: g.netCents,
      committedCents,
      availableCents,
      expiresOn: g.expiresOn,
      expired,
      usages: usages.map((u) => ({
        budgetCompetitionName: u.budgetCompetitionName ?? "Competencia",
        spendStatus: u.spendStatus,
        amountCents: u.actualCents ?? u.expectedCents,
      })),
    };
  });

  result.sort((a, b) =>
    (a.expiresOn ?? "9999-12-31").localeCompare(b.expiresOn ?? "9999-12-31"),
  );
  return result;
}

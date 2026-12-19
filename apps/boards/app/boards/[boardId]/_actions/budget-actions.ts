"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { db } from "@workspace/db";
import {
  HECHO_LIST_TITLE,
  moveBoardCardToList,
} from "@workspace/db/board-card-move";
import { recordCardActivity } from "@workspace/db/card-activity";
import {
  applyRemanenteToBudget,
  BudgetError,
  decideBudgetRemanenteLine,
  ensureCompetitionBudget,
  registerBudgetEquipmentPurchase,
  removeBudgetRemanenteLine,
  removeCompetitionSponsor,
  setBudgetPayingCompetitorCount,
  setBudgetUsesStripe,
  setBudgetWaiveDues,
  setBudgetWcaDuesOverride,
  submitBudgetStage,
  updateBudgetActuals,
  updateBudgetPlan,
  upsertCompetitionSponsor,
  type CompetitionBudgetSheet,
} from "@workspace/db/budget";
import {
  getAvailableRemanentesForCompetition,
  type AvailableRemanenteOption,
} from "@workspace/db/capital";
import {
  listEquipmentGuardians,
  listEquipmentTypes,
  type EquipmentPerson,
} from "@workspace/db/equipment";
import type { EquipmentType } from "@workspace/db/schema";
import {
  budgetSubmittedNotificationRow,
  competitionDelegatesOnly,
  insertNotifications,
} from "@workspace/db/notifications";
import { consumeRateLimit } from "@workspace/db/rate-limit";
import { boards, competitions } from "@workspace/db/schema";
import { log } from "@workspace/server/log";

import { canAccessBoard } from "@/lib/boards";
import {
  requireDelegate,
  requireSessionOrUnauthorized,
} from "@/lib/session";
import { getCalendarUrl } from "@/lib/urls";
import {
  fetchWcaRegistrationRevenueEstimate,
  type WcaRegistrationRevenueEstimate,
} from "@/lib/wca-registration-revenue";
import { autoMoveCardToHecho } from "../_lib/auto-move-card";
import {
  assertCardOnBoard,
  requireBoardAccess,
  touchBoardUpdatedAt,
} from "../_lib/board-access";
import {
  BOARDS_TOOLS_DENIED_MESSAGE,
  boardsToolsBetaDenial,
  boardHasToolsBeta,
} from "../_lib/boards-tools-beta";
import {
  budgetCardMode,
  type BudgetCardMode,
} from "../_lib/budget-cards";

export type BudgetCardData = CompetitionBudgetSheet;

export type BudgetCardResult =
  | { ok: true; data: BudgetCardData | null }
  | { ok: false; message: string };

export type BudgetMutationResult =
  | { ok: true; message: string; data: BudgetCardData }
  | { ok: false; message: string };

async function budgetCardCompetition(
  boardId: number,
  cardId: number,
  allowed: BudgetCardMode | BudgetCardMode[],
) {
  const card = await assertCardOnBoard(boardId, cardId);
  const mode = budgetCardMode(card.title);
  const allowedModes = Array.isArray(allowed) ? allowed : [allowed];
  if (!mode || !allowedModes.includes(mode)) {
    throw new Error("Esta tarjeta no maneja el presupuesto");
  }
  const board = await db.query.boards.findFirst({
    where: eq(boards.id, boardId),
    columns: { competitionId: true },
  });
  return { competitionId: board?.competitionId ?? null, mode };
}

async function rateLimit(userId: string) {
  const { allowed } = await consumeRateLimit({
    key: `boards:budget:user:${userId}`,
    windowMs: 10 * 60 * 1000,
    max: 60,
  });
  return allowed;
}

export async function loadBudgetCard(input: {
  boardId: number;
  cardId: number;
}): Promise<BudgetCardResult> {
  const session = await requireSessionOrUnauthorized();
  if (!(await canAccessBoard(session.user, input.boardId))) {
    return { ok: false, message: "No tienes acceso a este tablero" };
  }
  if (!(await boardHasToolsBeta(input.boardId))) {
    return { ok: false, message: BOARDS_TOOLS_DENIED_MESSAGE };
  }
  const { competitionId } = await budgetCardCompetition(input.boardId, input.cardId, [
    "plan",
    "mid",
    "final",
    "sponsors",
  ]);
  if (!competitionId) return { ok: true, data: null };
  return { ok: true, data: await ensureCompetitionBudget(db, competitionId) };
}

const cardSchema = z.object({
  boardId: z.number().int().positive(),
  cardId: z.number().int().positive(),
});

const lineCategory = z.enum([
  "sede",
  "viaticos_transporte",
  "viaticos_hospedaje",
  "viaticos_alimentos",
  "materiales",
  "comida_staff",
  "premios",
  "papeleria",
  "equipo",
  "cuota_wca",
  "cuota_ams",
  "comision_stripe",
  "inscripciones",
  "patrocinio_efectivo",
  "remanente",
  "otros",
]);

const savePlanSchema = cardSchema.extend({
  proposedRegistrationFeeCents: z.number().int().min(0).max(1_000_000_00),
  expectedCompetitorCount: z.number().int().min(0).max(5000),
  lines: z
    .array(
      z.object({
        id: z.number().int().positive().optional(),
        kind: z.enum(["expense", "income"]),
        category: lineCategory,
        label: z.string().max(160),
        expectedCents: z.number().int().min(0).max(50_000_000_00),
        expectedQuantity: z.number().int().min(0).max(100_000).nullable().optional(),
        expectedUnitCents: z
          .number()
          .int()
          .min(0)
          .max(50_000_000_00)
          .nullable()
          .optional(),
        notes: z.string().max(1000).optional(),
      }),
    )
    .max(80),
  submit: z.boolean(),
});

export async function saveBudgetPlanFromCard(
  raw: z.input<typeof savePlanSchema>,
): Promise<BudgetMutationResult> {
  const parsed = savePlanSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, message: "Revisa los montos del presupuesto" };
  }
  const input = parsed.data;
  const actor = await requireBoardAccess(input.boardId);
  const betaDenied = await boardsToolsBetaDenial(input.boardId);
  if (betaDenied) {
    return { ok: false, message: betaDenied };
  }
  if (!(await rateLimit(actor.id))) {
    return {
      ok: false,
      message: "Espera unos minutos antes de seguir editando el presupuesto",
    };
  }
  const { competitionId } = await budgetCardCompetition(
    input.boardId,
    input.cardId,
    "plan",
  );
  if (!competitionId) {
    return {
      ok: false,
      message: "Este tablero no está ligado a una competencia",
    };
  }

  try {
    const data = await db.transaction(async (tx) => {
      let sheet = await updateBudgetPlan(tx, {
        competitionId,
        proposedRegistrationFeeCents: input.proposedRegistrationFeeCents,
        expectedCompetitorCount: input.expectedCompetitorCount,
        lines: input.lines,
      });
      await recordCardActivity(tx, {
        cardId: input.cardId,
        actorId: actor.id,
        action: "card_updated",
        details: {
          tool: "budget",
          summary: input.submit
            ? "envió el presupuesto al delegado"
            : "guardó el presupuesto",
        },
      });
      if (input.submit) {
        sheet = await submitBudgetStage(tx, {
          competitionId,
          stage: "plan",
          actorUserId: actor.id,
        });
        await moveBoardCardToList(tx, {
          boardId: input.boardId,
          cardId: input.cardId,
          listTitle: HECHO_LIST_TITLE,
          actorId: actor.id,
        });
        const delegates = await competitionDelegatesOnly(tx, competitionId);
        await insertNotifications(
          tx,
          delegates.map((delegate) =>
            budgetSubmittedNotificationRow({
              recipient: delegate,
              actorId: actor.id,
              calendarUrl: getCalendarUrl(),
              competitionId,
              budgetId: sheet.budget.id,
              city: sheet.competition.name?.trim() || sheet.competition.city,
              type: "budget_plan_submitted",
            }),
          ),
        );
      }
      return sheet;
    });
    await touchBoardUpdatedAt(input.boardId);
    revalidatePath(`/boards/${input.boardId}`);
    return {
      ok: true,
      message: input.submit
        ? "Presupuesto enviado al delegado"
        : "Presupuesto guardado",
      data,
    };
  } catch (error) {
    if (error instanceof BudgetError) {
      return { ok: false, message: error.message };
    }
    if (error instanceof Error && /sesión desactualizada/i.test(error.message)) {
      return { ok: false, message: error.message };
    }
    log.error("boards.budget.plan_failed", { error, competitionId });
    return { ok: false, message: "No se pudo guardar el presupuesto" };
  }
}

const saveActualsSchema = cardSchema.extend({
  registrationRevenueCents: z.number().int().min(0).max(50_000_000_00),
  refundedStripeChargeCount: z.number().int().min(0).max(5000).optional(),
  /** null clears override; omit to leave unchanged. */
  stripeFeeOverrideActualCents: z
    .number()
    .int()
    .min(0)
    .max(50_000_000_00)
    .nullable()
    .optional(),
  remanenteNote: z.string().max(2000).optional(),
  hadOnTheSpotRegistrations: z.boolean().optional(),
  onTheSpotCompetitorCount: z
    .number()
    .int()
    .min(0)
    .max(5000)
    .nullable()
    .optional(),
  onTheSpotRevenueCents: z
    .number()
    .int()
    .min(0)
    .max(50_000_000_00)
    .nullable()
    .optional(),
  lines: z
    .array(
      z.object({
        id: z.number().int().positive(),
        label: z.string().max(160).optional(),
        actualCents: z.number().int().min(0).max(50_000_000_00),
        actualQuantity: z.number().int().min(0).max(100_000).nullable().optional(),
        actualUnitCents: z
          .number()
          .int()
          .min(0)
          .max(50_000_000_00)
          .nullable()
          .optional(),
        receiptStatus: z.enum(["pending", "in_drive", "missing_reason"]),
        receiptMissingReason: z.string().max(500).optional(),
        notes: z.string().max(1000).optional(),
      }),
    )
    .max(80),
  newLines: z
    .array(
      z.object({
        kind: z.enum(["expense", "income"]),
        label: z.string().max(160),
        actualCents: z.number().int().min(0).max(50_000_000_00),
        actualQuantity: z.number().int().min(0).max(100_000).nullable().optional(),
        actualUnitCents: z
          .number()
          .int()
          .min(0)
          .max(50_000_000_00)
          .nullable()
          .optional(),
        receiptStatus: z.enum(["pending", "in_drive", "missing_reason"]),
        receiptMissingReason: z.string().max(500).optional(),
        notes: z.string().max(1000).optional(),
      }),
    )
    .max(40)
    .optional(),
  stage: z.enum(["mid", "final"]),
  submit: z.boolean(),
});

export async function saveBudgetActualsFromCard(
  raw: z.input<typeof saveActualsSchema>,
): Promise<BudgetMutationResult> {
  const parsed = saveActualsSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, message: "Revisa los costos reales" };
  }
  const input = parsed.data;
  const actor = await requireBoardAccess(input.boardId);
  const betaDenied = await boardsToolsBetaDenial(input.boardId);
  if (betaDenied) {
    return { ok: false, message: betaDenied };
  }
  if (!(await rateLimit(actor.id))) {
    return {
      ok: false,
      message: "Espera unos minutos antes de seguir editando el presupuesto",
    };
  }
  const { competitionId } = await budgetCardCompetition(
    input.boardId,
    input.cardId,
    input.stage,
  );
  if (!competitionId) {
    return {
      ok: false,
      message: "Este tablero no está ligado a una competencia",
    };
  }

  const allowWcaDuesOverride = actor.role === "delegate";

  try {
    const data = await db.transaction(async (tx) => {
      let sheet = await updateBudgetActuals(tx, {
        competitionId,
        registrationRevenueCents: input.registrationRevenueCents,
        refundedStripeChargeCount: input.refundedStripeChargeCount,
        stripeFeeOverrideActualCents: input.stripeFeeOverrideActualCents,
        allowWcaDuesOverride,
        remanenteNote: input.remanenteNote,
        hadOnTheSpotRegistrations:
          input.stage === "final" ? input.hadOnTheSpotRegistrations : undefined,
        onTheSpotCompetitorCount:
          input.stage === "final" ? input.onTheSpotCompetitorCount : undefined,
        onTheSpotRevenueCents:
          input.stage === "final" ? input.onTheSpotRevenueCents : undefined,
        stage: input.stage,
        lines: input.lines,
        newLines: input.newLines,
      });
      await recordCardActivity(tx, {
        cardId: input.cardId,
        actorId: actor.id,
        action: "card_updated",
        details: {
          tool: "budget",
          summary: input.submit
            ? input.stage === "mid"
              ? "envió el primer avance de costos al delegado"
              : "envió el informe final de costos al delegado"
            : "guardó los costos reales",
        },
      });
      if (input.submit) {
        sheet = await submitBudgetStage(tx, {
          competitionId,
          stage: input.stage,
          actorUserId: actor.id,
        });
        await moveBoardCardToList(tx, {
          boardId: input.boardId,
          cardId: input.cardId,
          listTitle: HECHO_LIST_TITLE,
          actorId: actor.id,
        });
        const delegates = await competitionDelegatesOnly(tx, competitionId);
        await insertNotifications(
          tx,
          delegates.map((delegate) =>
            budgetSubmittedNotificationRow({
              recipient: delegate,
              actorId: actor.id,
              calendarUrl: getCalendarUrl(),
              competitionId,
              budgetId: sheet.budget.id,
              city: sheet.competition.name?.trim() || sheet.competition.city,
              type:
                input.stage === "mid"
                  ? "budget_mid_submitted"
                  : "budget_final_submitted",
            }),
          ),
        );
      }
      return sheet;
    });
    await touchBoardUpdatedAt(input.boardId);
    revalidatePath(`/boards/${input.boardId}`);
    return {
      ok: true,
      message: input.submit
        ? input.stage === "mid"
          ? "Primer avance enviado al delegado"
          : "Informe final enviado al delegado"
        : "Costos reales guardados",
      data,
    };
  } catch (error) {
    if (error instanceof BudgetError) {
      return { ok: false, message: error.message };
    }
    log.error("boards.budget.actuals_failed", { error, competitionId });
    return { ok: false, message: "No se pudieron guardar los costos reales" };
  }
}

export type EstimateRegistrationRevenueResult =
  | { ok: true; estimate: WcaRegistrationRevenueEstimate }
  | { ok: false; message: string };

/** Prefills inscription revenue from accepted WCA competitors (excl. staff). */
export async function estimateRegistrationRevenueFromWca(input: {
  boardId: number;
  cardId: number;
}): Promise<EstimateRegistrationRevenueResult> {
  const session = await requireSessionOrUnauthorized();
  if (!(await canAccessBoard(session.user, input.boardId))) {
    return { ok: false, message: "No tienes acceso a este tablero" };
  }
  if (!(await boardHasToolsBeta(input.boardId))) {
    return { ok: false, message: BOARDS_TOOLS_DENIED_MESSAGE };
  }
  if (!(await rateLimit(session.user.id))) {
    return {
      ok: false,
      message: "Espera unos minutos antes de consultar la WCA de nuevo",
    };
  }

  const { competitionId } = await budgetCardCompetition(
    input.boardId,
    input.cardId,
    ["mid", "final"],
  );
  if (!competitionId) {
    return {
      ok: false,
      message: "Este tablero no está ligado a una competencia",
    };
  }

  const [competition, sheet] = await Promise.all([
    db.query.competitions.findFirst({
      where: eq(competitions.id, competitionId),
      columns: { wcaCompetitionUrl: true },
    }),
    ensureCompetitionBudget(db, competitionId),
  ]);

  const wcaUrl = competition?.wcaCompetitionUrl?.trim();
  if (!wcaUrl) {
    return {
      ok: false,
      message:
        "Falta la URL de la WCA en la tarjeta Sitio web para consultar inscritos.",
    };
  }

  const result = await fetchWcaRegistrationRevenueEstimate({
    wcaCompetitionUrl: wcaUrl,
    budgetFeeCents: sheet.budget.proposedRegistrationFeeCents,
  });
  if (result.ok) {
    await setBudgetUsesStripe(
      db,
      competitionId,
      result.estimate.usesPaymentIntegrations,
      { fromWca: true },
    );
    await setBudgetPayingCompetitorCount(
      db,
      competitionId,
      result.estimate.payingCompetitors,
    );
    // Refresh sheet so fee lines match Stripe flag + paying count.
    await ensureCompetitionBudget(db, competitionId);
  }
  return result;
}

const usesStripeSchema = cardSchema.extend({
  usesStripe: z.boolean(),
});

export async function setBudgetUsesStripeFromCard(
  raw: z.input<typeof usesStripeSchema>,
): Promise<BudgetMutationResult> {
  const parsed = usesStripeSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, message: "Revisa la opción de Stripe" };
  }
  const input = parsed.data;
  const actor = await requireBoardAccess(input.boardId);
  const betaDenied = await boardsToolsBetaDenial(input.boardId);
  if (betaDenied) {
    return { ok: false, message: betaDenied };
  }
  if (!(await rateLimit(actor.id))) {
    return {
      ok: false,
      message: "Espera unos minutos antes de seguir editando el presupuesto",
    };
  }
  const { competitionId } = await budgetCardCompetition(
    input.boardId,
    input.cardId,
    "plan",
  );
  if (!competitionId) {
    return {
      ok: false,
      message: "Este tablero no está ligado a una competencia",
    };
  }

  try {
    const before = await ensureCompetitionBudget(db, competitionId);
    if (before.budget.usesStripeFromWca) {
      return {
        ok: false,
        message: "Stripe ya viene de la WCA y no se puede cambiar a mano",
      };
    }
    if (before.budget.status !== "draft") {
      return {
        ok: false,
        message: "El presupuesto ya no se puede editar en esta etapa",
      };
    }
    await setBudgetUsesStripe(db, competitionId, input.usesStripe);
    await recordCardActivity(db, {
      cardId: input.cardId,
      actorId: actor.id,
      action: "card_updated",
      details: {
        tool: "budget",
        summary: input.usesStripe
          ? "incluyó la comisión de Stripe en el presupuesto"
          : "quitó la comisión de Stripe del presupuesto",
      },
    });
    await touchBoardUpdatedAt(input.boardId);
    revalidatePath(`/boards/${input.boardId}`);
    const data = await ensureCompetitionBudget(db, competitionId);
    return {
      ok: true,
      message: input.usesStripe
        ? "Comisión Stripe incluida en el presupuesto"
        : "Comisión Stripe quitada del presupuesto",
      data,
    };
  } catch (error) {
    if (error instanceof BudgetError) {
      return { ok: false, message: error.message };
    }
    log.error("boards.budget.uses_stripe_failed", { error, competitionId });
    return { ok: false, message: "No se pudo actualizar Stripe" };
  }
}

export type BudgetEquipmentOptions = {
  types: EquipmentType[];
  guardians: EquipmentPerson[];
  /** The delegate loading the form; default guardian when they are one. */
  currentUserId: string;
};

export async function loadBudgetEquipmentOptions(input: {
  boardId: number;
}): Promise<
  | { ok: true; data: BudgetEquipmentOptions }
  | { ok: false; message: string }
> {
  const delegate = await requireDelegate();
  if (!delegate.ok) {
    return { ok: false, message: delegate.message };
  }
  if (!(await canAccessBoard(delegate.session.user, input.boardId))) {
    return { ok: false, message: "No tienes acceso a este tablero" };
  }
  if (!(await boardHasToolsBeta(input.boardId))) {
    return { ok: false, message: BOARDS_TOOLS_DENIED_MESSAGE };
  }
  const [types, guardians] = await Promise.all([
    listEquipmentTypes(db),
    listEquipmentGuardians(db),
  ]);
  return {
    ok: true,
    data: {
      types: types.filter((type) => !type.obsoleteAt),
      guardians,
      currentUserId: delegate.session.user.id,
    },
  };
}

const registerEquipmentSchema = cardSchema.extend({
  equipmentTypeId: z.number().int().positive(),
  guardianUserId: z.string().min(1),
  quantity: z.number().int().positive().max(1000),
  unitCents: z.number().int().min(0).max(50_000_000_00),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  description: z.string().max(500).optional(),
  source: z.string().max(120).optional(),
});

export async function registerBudgetEquipmentFromCard(
  raw: z.input<typeof registerEquipmentSchema>,
): Promise<BudgetMutationResult & { createdSkus?: string[] }> {
  const parsed = registerEquipmentSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, message: "Revisa los datos del equipo" };
  }
  const input = parsed.data;
  const delegate = await requireDelegate();
  if (!delegate.ok) {
    return { ok: false, message: delegate.message };
  }
  if (!(await canAccessBoard(delegate.session.user, input.boardId))) {
    return { ok: false, message: "No tienes acceso a este tablero" };
  }
  const betaDenied = await boardsToolsBetaDenial(input.boardId);
  if (betaDenied) {
    return { ok: false, message: betaDenied };
  }
  if (!(await rateLimit(delegate.session.user.id))) {
    return {
      ok: false,
      message: "Espera unos minutos antes de seguir editando el presupuesto",
    };
  }
  const { competitionId } = await budgetCardCompetition(
    input.boardId,
    input.cardId,
    ["plan", "mid", "final"],
  );
  if (!competitionId) {
    return {
      ok: false,
      message: "Este tablero no está ligado a una competencia",
    };
  }

  try {
    const result = await db.transaction(async (tx) =>
      registerBudgetEquipmentPurchase(tx, {
        competitionId,
        actorUserId: delegate.session.user.id,
        equipmentTypeId: input.equipmentTypeId,
        guardianUserId: input.guardianUserId,
        quantity: input.quantity,
        unitCents: input.unitCents,
        date: input.date,
        description: input.description,
        source: input.source,
      }),
    );
    const { createdSkus, ...data } = result;
    await recordCardActivity(db, {
      cardId: input.cardId,
      actorId: delegate.session.user.id,
      action: "card_updated",
      details: {
        tool: "budget",
        summary: createdSkus.length
          ? `registró compra de equipo (${createdSkus.length} SKU)`
          : "registró compra de equipo en inventario y presupuesto",
      },
    });
    await touchBoardUpdatedAt(input.boardId);
    revalidatePath(`/boards/${input.boardId}`);
    log.info("boards.budget.equipment_registered", {
      competitionId,
      acquisitionLineCount: 1,
      createdSkus: createdSkus.length,
      actorId: delegate.session.user.id,
    });
    return {
      ok: true,
      message: createdSkus.length
        ? `Equipo registrado en inventario (${createdSkus.length} SKU)`
        : "Equipo registrado en inventario y presupuesto",
      data,
      createdSkus,
    };
  } catch (error) {
    if (error instanceof BudgetError) {
      return { ok: false, message: error.message };
    }
    log.error("boards.budget.equipment_failed", { error, competitionId });
    return { ok: false, message: "No se pudo registrar el equipo" };
  }
}

const waiveDuesSchema = cardSchema.extend({
  waiveWcaDues: z.boolean().optional(),
  waiveAmsDues: z.boolean().optional(),
});

export async function setBudgetWaiveDuesFromCard(
  raw: z.input<typeof waiveDuesSchema>,
): Promise<BudgetMutationResult> {
  const parsed = waiveDuesSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, message: "Revisa la condonación de cuotas" };
  }
  const input = parsed.data;
  const delegate = await requireDelegate();
  if (!delegate.ok) {
    return { ok: false, message: delegate.message };
  }
  if (!(await canAccessBoard(delegate.session.user, input.boardId))) {
    return { ok: false, message: "No tienes acceso a este tablero" };
  }
  const betaDenied = await boardsToolsBetaDenial(input.boardId);
  if (betaDenied) {
    return { ok: false, message: betaDenied };
  }
  if (!(await rateLimit(delegate.session.user.id))) {
    return {
      ok: false,
      message: "Espera unos minutos antes de seguir editando el presupuesto",
    };
  }
  const { competitionId } = await budgetCardCompetition(
    input.boardId,
    input.cardId,
    ["plan", "mid", "final"],
  );
  if (!competitionId) {
    return {
      ok: false,
      message: "Este tablero no está ligado a una competencia",
    };
  }

  try {
    await setBudgetWaiveDues(db, competitionId, {
      waiveWcaDues: input.waiveWcaDues,
      waiveAmsDues: input.waiveAmsDues,
    });
    await recordCardActivity(db, {
      cardId: input.cardId,
      actorId: delegate.session.user.id,
      action: "card_updated",
      details: {
        tool: "budget",
        summary: "actualizó la condonación de cuotas",
      },
    });
    await touchBoardUpdatedAt(input.boardId);
    revalidatePath(`/boards/${input.boardId}`);
    const data = await ensureCompetitionBudget(db, competitionId);
    return {
      ok: true,
      message: "Condonación de cuotas actualizada",
      data,
    };
  } catch (error) {
    if (error instanceof BudgetError) {
      return { ok: false, message: error.message };
    }
    log.error("boards.budget.waive_dues_failed", { error, competitionId });
    return { ok: false, message: "No se pudo actualizar la condonación" };
  }
}

const wcaDuesOverrideSchema = cardSchema.extend({
  /** null clears the override and restores the formula. */
  wcaDuesOverrideActualCents: z
    .number()
    .int()
    .min(0)
    .max(50_000_000_00)
    .nullable(),
});

/** Delegate-only: set Cuota WCA actual from the WFC invoice (MXN). */
export async function setBudgetWcaDuesOverrideFromCard(
  raw: z.input<typeof wcaDuesOverrideSchema>,
): Promise<BudgetMutationResult> {
  const parsed = wcaDuesOverrideSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, message: "Revisa el monto de la cuota WCA" };
  }
  const input = parsed.data;
  const delegate = await requireDelegate();
  if (!delegate.ok) {
    return { ok: false, message: delegate.message };
  }
  if (!(await canAccessBoard(delegate.session.user, input.boardId))) {
    return { ok: false, message: "No tienes acceso a este tablero" };
  }
  const betaDenied = await boardsToolsBetaDenial(input.boardId);
  if (betaDenied) {
    return { ok: false, message: betaDenied };
  }
  if (!(await rateLimit(delegate.session.user.id))) {
    return {
      ok: false,
      message: "Espera unos minutos antes de seguir editando el presupuesto",
    };
  }
  const { competitionId } = await budgetCardCompetition(
    input.boardId,
    input.cardId,
    ["mid", "final"],
  );
  if (!competitionId) {
    return {
      ok: false,
      message: "Este tablero no está ligado a una competencia",
    };
  }

  try {
    await setBudgetWcaDuesOverride(
      db,
      competitionId,
      input.wcaDuesOverrideActualCents,
    );
    await recordCardActivity(db, {
      cardId: input.cardId,
      actorId: delegate.session.user.id,
      action: "card_updated",
      details: {
        tool: "budget",
        summary:
          input.wcaDuesOverrideActualCents == null
            ? "restauró la estimación de cuota WCA"
            : "actualizó la cuota WCA real",
      },
    });
    await touchBoardUpdatedAt(input.boardId);
    revalidatePath(`/boards/${input.boardId}`);
    const data = await ensureCompetitionBudget(db, competitionId);
    return {
      ok: true,
      message:
        input.wcaDuesOverrideActualCents == null
          ? "Cuota WCA vuelve a la estimación USD→MXN"
          : "Cuota WCA real (MXN) actualizada",
      data,
    };
  } catch (error) {
    if (error instanceof BudgetError) {
      return { ok: false, message: error.message };
    }
    log.error("boards.budget.wca_dues_override_failed", {
      error,
      competitionId,
    });
    return { ok: false, message: "No se pudo actualizar la cuota WCA" };
  }
}

const sponsorSchema = cardSchema.extend({
  sponsorId: z.number().int().positive().optional(),
  name: z.string().max(160),
  type: z.enum(["cash", "in_kind"]),
  amountCents: z.number().int().min(0).max(50_000_000_00).nullable().optional(),
  conditions: z.string().max(2000).optional(),
  logoUrl: z.string().max(2000).optional(),
});

export async function saveSponsorFromCard(
  raw: z.input<typeof sponsorSchema>,
): Promise<BudgetMutationResult> {
  const parsed = sponsorSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, message: "Revisa los datos del patrocinador" };
  }
  const input = parsed.data;
  const actor = await requireBoardAccess(input.boardId);
  const betaDenied = await boardsToolsBetaDenial(input.boardId);
  if (betaDenied) {
    return { ok: false, message: betaDenied };
  }
  if (!(await rateLimit(actor.id))) {
    return {
      ok: false,
      message: "Espera unos minutos antes de seguir editando patrocinios",
    };
  }
  const { competitionId } = await budgetCardCompetition(
    input.boardId,
    input.cardId,
    "sponsors",
  );
  if (!competitionId) {
    return {
      ok: false,
      message: "Este tablero no está ligado a una competencia",
    };
  }

  try {
    const data = await upsertCompetitionSponsor(db, {
      competitionId,
      sponsorId: input.sponsorId,
      name: input.name,
      type: input.type,
      amountCents: input.amountCents,
      conditions: input.conditions,
      logoUrl: input.logoUrl,
      actorUserId: actor.id,
    });
    await recordCardActivity(db, {
      cardId: input.cardId,
      actorId: actor.id,
      action: "card_updated",
      details: {
        tool: "sponsors",
        summary: input.sponsorId
          ? `actualizó al patrocinador ${input.name.trim()}`
          : `agregó al patrocinador ${input.name.trim()}`,
      },
    });
    if (data.sponsors.length > 0) {
      await autoMoveCardToHecho({
        boardId: input.boardId,
        cardId: input.cardId,
        actor: { id: actor.id, name: actor.name },
        notifyReview: true,
      });
    }
    await touchBoardUpdatedAt(input.boardId);
    revalidatePath(`/boards/${input.boardId}`);
    return {
      ok: true,
      message: input.sponsorId ? "Patrocinador actualizado" : "Patrocinador agregado",
      data,
    };
  } catch (error) {
    if (error instanceof BudgetError) {
      return { ok: false, message: error.message };
    }
    log.error("boards.budget.sponsor_failed", { error, competitionId });
    return { ok: false, message: "No se pudo guardar el patrocinador" };
  }
}

const removeSponsorSchema = cardSchema.extend({
  sponsorId: z.number().int().positive(),
});

export async function removeSponsorFromCard(
  raw: z.input<typeof removeSponsorSchema>,
): Promise<BudgetMutationResult> {
  const parsed = removeSponsorSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, message: "Patrocinador inválido" };
  }
  const input = parsed.data;
  const actor = await requireBoardAccess(input.boardId);
  const betaDenied = await boardsToolsBetaDenial(input.boardId);
  if (betaDenied) {
    return { ok: false, message: betaDenied };
  }
  if (!(await rateLimit(actor.id))) {
    return {
      ok: false,
      message: "Espera unos minutos antes de seguir editando patrocinios",
    };
  }
  const { competitionId } = await budgetCardCompetition(
    input.boardId,
    input.cardId,
    "sponsors",
  );
  if (!competitionId) {
    return {
      ok: false,
      message: "Este tablero no está ligado a una competencia",
    };
  }

  try {
    const data = await removeCompetitionSponsor(db, {
      competitionId,
      sponsorId: input.sponsorId,
    });
    await recordCardActivity(db, {
      cardId: input.cardId,
      actorId: actor.id,
      action: "card_updated",
      details: {
        tool: "sponsors",
        summary: "eliminó un patrocinador",
      },
    });
    await touchBoardUpdatedAt(input.boardId);
    revalidatePath(`/boards/${input.boardId}`);
    return { ok: true, message: "Patrocinador eliminado", data };
  } catch (error) {
    if (error instanceof BudgetError) {
      return { ok: false, message: error.message };
    }
    log.error("boards.budget.sponsor_remove_failed", { error, competitionId });
    return { ok: false, message: "No se pudo eliminar el patrocinador" };
  }
}

export async function loadAvailableRemanentesForCard(input: {
  boardId: number;
  cardId: number;
}): Promise<
  | {
      ok: true;
      options: AvailableRemanenteOption[];
      currentUserId: string;
      isDelegate: boolean;
    }
  | { ok: false; message: string }
> {
  const session = await requireSessionOrUnauthorized();
  if (!(await canAccessBoard(session.user, input.boardId))) {
    return { ok: false, message: "No tienes acceso a este tablero" };
  }
  if (!(await boardHasToolsBeta(input.boardId))) {
    return { ok: false, message: BOARDS_TOOLS_DENIED_MESSAGE };
  }
  const { competitionId } = await budgetCardCompetition(
    input.boardId,
    input.cardId,
    ["plan", "mid", "final"],
  );
  const currentUserId = session.user.id;
  const isDelegate = session.user.role === "delegate";
  if (!competitionId) {
    return { ok: true, options: [], currentUserId, isDelegate };
  }
  const options = await getAvailableRemanentesForCompetition(
    db,
    competitionId,
    { viewerUserId: currentUserId },
  );
  return { ok: true, options, currentUserId, isDelegate };
}

const applyRemanenteSchema = cardSchema.extend({
  sourceSettlementId: z.number().int().positive(),
  amountCents: z.number().int().positive().max(50_000_000_00),
});

export async function applyRemanenteFromCard(
  raw: z.infer<typeof applyRemanenteSchema>,
): Promise<BudgetCardResult> {
  const session = await requireSessionOrUnauthorized();
  const parsed = applyRemanenteSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, message: "Revisa el monto del remanente" };
  }
  const input = parsed.data;
  if (!(await canAccessBoard(session.user, input.boardId))) {
    return { ok: false, message: "No tienes acceso a este tablero" };
  }
  if (!(await boardHasToolsBeta(input.boardId))) {
    return { ok: false, message: BOARDS_TOOLS_DENIED_MESSAGE };
  }
  const { competitionId } = await budgetCardCompetition(
    input.boardId,
    input.cardId,
    ["plan", "mid", "final"],
  );
  if (!competitionId) {
    return {
      ok: false,
      message: "Este tablero no está ligado a una competencia",
    };
  }

  try {
    const data = await applyRemanenteToBudget(db, {
      competitionId,
      sourceSettlementId: input.sourceSettlementId,
      amountCents: input.amountCents,
      actorUserId: session.user.id,
    });
    await recordCardActivity(db, {
      cardId: input.cardId,
      actorId: session.user.id,
      action: "card_updated",
      details: {
        tool: "budget",
        summary: "aplicó un remanente disponible al presupuesto",
      },
    });
    await touchBoardUpdatedAt(input.boardId);
    revalidatePath(`/boards/${input.boardId}`);
    return { ok: true, data };
  } catch (error) {
    if (error instanceof BudgetError) {
      return { ok: false, message: error.message };
    }
    log.error("boards.budget.remanente_apply_failed", { error, competitionId });
    return { ok: false, message: "No se pudo aplicar el remanente" };
  }
}

const removeRemanenteSchema = cardSchema.extend({
  lineId: z.number().int().positive(),
});

export async function removeRemanenteFromCard(
  raw: z.infer<typeof removeRemanenteSchema>,
): Promise<BudgetCardResult> {
  const session = await requireSessionOrUnauthorized();
  const parsed = removeRemanenteSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, message: "Línea inválida" };
  }
  const input = parsed.data;
  if (!(await canAccessBoard(session.user, input.boardId))) {
    return { ok: false, message: "No tienes acceso a este tablero" };
  }
  if (!(await boardHasToolsBeta(input.boardId))) {
    return { ok: false, message: BOARDS_TOOLS_DENIED_MESSAGE };
  }
  const { competitionId } = await budgetCardCompetition(
    input.boardId,
    input.cardId,
    ["plan", "mid", "final"],
  );
  if (!competitionId) {
    return {
      ok: false,
      message: "Este tablero no está ligado a una competencia",
    };
  }

  try {
    const data = await removeBudgetRemanenteLine(db, {
      competitionId,
      lineId: input.lineId,
    });
    await recordCardActivity(db, {
      cardId: input.cardId,
      actorId: session.user.id,
      action: "card_updated",
      details: {
        tool: "budget",
        summary: "quitó un remanente del presupuesto",
      },
    });
    await touchBoardUpdatedAt(input.boardId);
    revalidatePath(`/boards/${input.boardId}`);
    return { ok: true, data };
  } catch (error) {
    if (error instanceof BudgetError) {
      return { ok: false, message: error.message };
    }
    log.error("boards.budget.remanente_remove_failed", {
      error,
      competitionId,
    });
    return { ok: false, message: "No se pudo quitar el remanente" };
  }
}

const decideRemanenteSchema = cardSchema.extend({
  lineId: z.number().int().positive(),
  decision: z.enum(["approved", "rejected"]),
});

export async function decideRemanenteFromCard(
  raw: z.infer<typeof decideRemanenteSchema>,
): Promise<BudgetCardResult> {
  const session = await requireSessionOrUnauthorized();
  const parsed = decideRemanenteSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, message: "Decisión inválida" };
  }
  const input = parsed.data;
  if (!(await canAccessBoard(session.user, input.boardId))) {
    return { ok: false, message: "No tienes acceso a este tablero" };
  }
  if (!(await boardHasToolsBeta(input.boardId))) {
    return { ok: false, message: BOARDS_TOOLS_DENIED_MESSAGE };
  }
  const { competitionId } = await budgetCardCompetition(
    input.boardId,
    input.cardId,
    ["plan", "mid", "final"],
  );
  if (!competitionId) {
    return {
      ok: false,
      message: "Este tablero no está ligado a una competencia",
    };
  }

  try {
    const data = await decideBudgetRemanenteLine(db, {
      competitionId,
      lineId: input.lineId,
      actorUserId: session.user.id,
      actorIsDelegate: session.user.role === "delegate",
      decision: input.decision,
    });
    await recordCardActivity(db, {
      cardId: input.cardId,
      actorId: session.user.id,
      action: "card_updated",
      details: {
        tool: "budget",
        summary:
          input.decision === "approved"
            ? "aprobó el uso de un remanente en el presupuesto"
            : "rechazó el uso de un remanente en el presupuesto",
      },
    });
    await touchBoardUpdatedAt(input.boardId);
    revalidatePath(`/boards/${input.boardId}`);
    return { ok: true, data };
  } catch (error) {
    if (error instanceof BudgetError) {
      return { ok: false, message: error.message };
    }
    log.error("boards.budget.remanente_decide_failed", {
      error,
      competitionId,
    });
    return { ok: false, message: "No se pudo registrar la decisión" };
  }
}

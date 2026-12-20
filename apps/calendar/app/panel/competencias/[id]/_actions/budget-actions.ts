"use server";

import { eq } from "drizzle-orm";
import { z } from "zod";

import { db } from "@workspace/db";
import {
  BOARDS_TOOLS_DENIED_MESSAGE,
  competitionHasBoardsToolsBeta,
} from "@workspace/db/beta-features";
import {
  APPROVED_LIST_TITLE,
  findCompetitionCardByTitles,
  HACIENDO_LIST_TITLE,
  moveCompetitionCardToList,
} from "@workspace/db/board-card-move";
import {
  BudgetError,
  decideBudgetStage,
  reopenClosedBudget,
  setBudgetDriveUrls,
} from "@workspace/db/budget";
import {
  BUDGET_FINAL_CARD_TITLE,
  BUDGET_MID_CARD_TITLE,
  BUDGET_PLAN_CARD_TITLE,
} from "@workspace/db/data/ams-board-template";
import {
  budgetStageApprovedNotificationRow,
  competitionOrganizersOnly,
  insertNotifications,
} from "@workspace/db/notifications";
import { competitions } from "@workspace/db/schema";
import { ActionError, runAction, type ActionResult } from "@workspace/server/action";
import { log } from "@workspace/server/log";

import { requireDelegate } from "@/lib/session";
import { getBoardsUrl, getCalendarUrl } from "@/lib/urls";

async function requireBudgetDelegate(competitionId: number) {
  const result = await requireDelegate();
  if (!result.ok) {
    throw new ActionError(result.message ?? "Solo delegados");
  }
  const competition = await db.query.competitions.findFirst({
    where: eq(competitions.id, competitionId),
    columns: { boardId: true },
  });
  if (
    !(await competitionHasBoardsToolsBeta(db, competition?.boardId ?? null))
  ) {
    throw new ActionError(BOARDS_TOOLS_DENIED_MESSAGE);
  }
  return result.session.user;
}

async function notifyOrganizersOfStage(input: {
  actorId: string;
  competitionId: number;
  budgetId: number;
  city: string;
  statusLabel: string;
  budgetStage: string;
  cardTitles: string[];
  reviewNote?: string | null;
}) {
  const [organizers, cardLink] = await Promise.all([
    competitionOrganizersOnly(db, input.competitionId),
    findCompetitionCardByTitles(db, input.competitionId, input.cardTitles),
  ]);
  await insertNotifications(
    db,
    organizers.map((organizer) => {
      const row = budgetStageApprovedNotificationRow({
        recipient: organizer,
        actorId: input.actorId,
        urls: {
          calendarUrl: getCalendarUrl(),
          boardsUrl: getBoardsUrl(),
        },
        competitionId: input.competitionId,
        budgetId: input.budgetId,
        city: input.city,
        statusLabel: input.statusLabel,
        budgetStage: input.budgetStage,
        boardId: cardLink?.boardId,
        cardId: cardLink?.cardId,
      });
      if (input.reviewNote) {
        row.payload = {
          ...row.payload,
          reviewNote: input.reviewNote,
        };
      }
      return row;
    }),
  );
}

export async function setBudgetDriveUrlsAction(
  _state: ActionResult | null,
  data: FormData,
): Promise<ActionResult> {
  return runAction(async () => {
    const competitionId = Number(data.get("competitionId"));
    if (!Number.isInteger(competitionId) || competitionId <= 0) {
      throw new ActionError("Competencia inválida");
    }
    const actor = await requireBudgetDelegate(competitionId);
    const receiptsDriveUrl = String(data.get("receiptsDriveUrl") ?? "");
    const spreadsheetUrl = String(data.get("spreadsheetUrl") ?? "");
    try {
      await setBudgetDriveUrls(db, {
        competitionId,
        receiptsDriveUrl,
        spreadsheetUrl,
      });
    } catch (error) {
      if (error instanceof BudgetError) throw new ActionError(error.message);
      throw error;
    }
    log.info("calendar.budget.drive_urls_set", {
      competitionId,
      actorId: actor.id,
    });
    return { ok: true, message: "Enlaces de Drive guardados" };
  });
}

export async function decideBudgetStageAction(
  _state: ActionResult | null,
  data: FormData,
): Promise<ActionResult> {
  return runAction(async () => {
    const competitionId = Number(data.get("competitionId"));
    const stage = String(data.get("stage") ?? "");
    const decision = String(data.get("decision") ?? "");
    const remanenteDecision = String(data.get("remanenteDecision") ?? "");
    const reviewNote = String(data.get("reviewNote") ?? "");
    const parsed = z
      .object({
        competitionId: z.number().int().positive(),
        stage: z.enum(["plan", "mid", "final"]),
        decision: z.enum(["approved", "rejected"]),
        remanenteDecision: z.string().max(2000).optional(),
        reviewNote: z.string().max(2000).optional(),
      })
      .safeParse({
        competitionId,
        stage,
        decision,
        remanenteDecision: remanenteDecision || undefined,
        reviewNote: reviewNote || undefined,
      });
    if (!parsed.success) throw new ActionError("Solicitud inválida");
    const actor = await requireBudgetDelegate(parsed.data.competitionId);

    try {
      const sheet = await decideBudgetStage(db, {
        competitionId: parsed.data.competitionId,
        stage: parsed.data.stage,
        decision: parsed.data.decision,
        actorUserId: actor.id,
        remanenteDecision: parsed.data.remanenteDecision,
        reviewNote: parsed.data.reviewNote,
      });
      const labels = {
        plan: {
          approved: "presupuesto aprobado",
          rejected: "presupuesto devuelto",
          titles: [
            BUDGET_PLAN_CARD_TITLE,
            "Excel de costos y viabilidad",
          ],
        },
        mid: {
          approved: "primer avance aprobado",
          rejected: "primer avance devuelto",
          titles: [BUDGET_MID_CARD_TITLE, "Manejo de fondos del evento"],
        },
        final: {
          approved: "informe final cerrado",
          rejected: "informe final devuelto",
          titles: [
            BUDGET_FINAL_CARD_TITLE,
            "Generar un resumen financiero del evento",
          ],
        },
      }[parsed.data.stage];
      await moveCompetitionCardToList(db, {
        competitionId: parsed.data.competitionId,
        titles: labels.titles,
        listTitle:
          parsed.data.decision === "approved"
            ? APPROVED_LIST_TITLE
            : HACIENDO_LIST_TITLE,
        allowDowngrade: parsed.data.decision === "rejected",
        actorId: actor.id,
      });
      await notifyOrganizersOfStage({
        actorId: actor.id,
        competitionId: parsed.data.competitionId,
        budgetId: sheet.budget.id,
        city: sheet.competition.name?.trim() || sheet.competition.city,
        statusLabel:
          parsed.data.decision === "approved"
            ? labels.approved
            : labels.rejected,
        budgetStage: parsed.data.stage,
        cardTitles: labels.titles,
        reviewNote:
          parsed.data.decision === "rejected"
            ? parsed.data.reviewNote
            : null,
      });
      log.info("calendar.budget.stage_decided", {
        competitionId: parsed.data.competitionId,
        stage: parsed.data.stage,
        decision: parsed.data.decision,
        actorId: actor.id,
      });
      return {
        ok: true,
        message:
          parsed.data.decision === "approved"
            ? "Etapa aprobada"
            : "Devuelto a los organizadores",
      };
    } catch (error) {
      if (error instanceof BudgetError) throw new ActionError(error.message);
      throw error;
    }
  });
}

export async function reopenClosedBudgetAction(
  _state: ActionResult | null,
  data: FormData,
): Promise<ActionResult> {
  return runAction(async () => {
    const competitionId = Number(data.get("competitionId"));
    const reviewNote = String(data.get("reviewNote") ?? "").trim();
    const parsed = z
      .object({
        competitionId: z.number().int().positive(),
        reviewNote: z.string().min(1, "Escribe el motivo").max(2000),
      })
      .safeParse({
        competitionId,
        reviewNote,
      });
    if (!parsed.success) {
      throw new ActionError("Escribe el motivo para reabrir el informe final");
    }
    const actor = await requireBudgetDelegate(parsed.data.competitionId);

    try {
      const sheet = await reopenClosedBudget(db, {
        competitionId: parsed.data.competitionId,
        actorUserId: actor.id,
        reviewNote: parsed.data.reviewNote,
      });
      const titles = [
        BUDGET_FINAL_CARD_TITLE,
        "Generar un resumen financiero del evento",
      ];
      await moveCompetitionCardToList(db, {
        competitionId: parsed.data.competitionId,
        titles,
        listTitle: HACIENDO_LIST_TITLE,
        allowDowngrade: true,
        actorId: actor.id,
      });
      await notifyOrganizersOfStage({
        actorId: actor.id,
        competitionId: parsed.data.competitionId,
        budgetId: sheet.budget.id,
        city: sheet.competition.name?.trim() || sheet.competition.city,
        statusLabel: "informe final reabierto",
        budgetStage: "final",
        cardTitles: titles,
        reviewNote: parsed.data.reviewNote,
      });
      log.info("calendar.budget.final_reopened", {
        competitionId: parsed.data.competitionId,
        actorId: actor.id,
      });
      return { ok: true, message: "Informe final reabierto" };
    } catch (error) {
      if (error instanceof BudgetError) throw new ActionError(error.message);
      throw error;
    }
  });
}


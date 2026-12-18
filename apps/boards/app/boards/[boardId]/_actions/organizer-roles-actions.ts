"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { db } from "@workspace/db";
import { recordCardActivity } from "@workspace/db/card-activity";
import { ORGANIZER_DUTIES_CARD_TITLE } from "@workspace/db/data/ams-board-template";
import {
  listCompetitionOrganizerRoles,
  MAX_ORGANIZER_ROLE_DESCRIPTION_LENGTH,
  OrganizerRolesError,
  saveCompetitionOrganizerRoles,
  type CompetitionOrganizerRole,
} from "@workspace/db/organizer-roles";
import { consumeRateLimit } from "@workspace/db/rate-limit";
import { boards } from "@workspace/db/schema";
import { log } from "@workspace/server/log";

import {
  assertCardOnBoard,
  requireBoardAccess,
  touchBoardUpdatedAt,
} from "../_lib/board-access";

export type OrganizerRolesData = {
  organizers: CompetitionOrganizerRole[];
};

export type OrganizerRolesResult =
  | { ok: true; data: OrganizerRolesData }
  | { ok: false; message: string };

const cardSchema = z.object({
  boardId: z.number().int().positive(),
  cardId: z.number().int().positive(),
});

const saveSchema = cardSchema.extend({
  roles: z
    .array(
      z.object({
        userId: z.string().min(1),
        roleDescription: z
          .string()
          .max(MAX_ORGANIZER_ROLE_DESCRIPTION_LENGTH),
      }),
    )
    .max(50),
});

async function dutiesCardCompetition(boardId: number, cardId: number) {
  const card = await assertCardOnBoard(boardId, cardId);
  if (card.title.trim() !== ORGANIZER_DUTIES_CARD_TITLE) {
    throw new Error("Esta tarjeta no maneja los roles de organizadores");
  }
  const board = await db.query.boards.findFirst({
    where: eq(boards.id, boardId),
    columns: { competitionId: true },
  });
  return board?.competitionId ?? null;
}

export async function loadOrganizerRolesCard(input: {
  boardId: number;
  cardId: number;
}): Promise<OrganizerRolesResult> {
  await requireBoardAccess(input.boardId);
  let competitionId: number | null;
  try {
    competitionId = await dutiesCardCompetition(input.boardId, input.cardId);
  } catch {
    return { ok: false, message: "No se pudo cargar los roles" };
  }
  if (!competitionId) {
    return {
      ok: false,
      message: "Este tablero no está ligado a una competencia",
    };
  }

  const organizers = await listCompetitionOrganizerRoles(db, competitionId);
  return { ok: true, data: { organizers } };
}

export async function saveOrganizerRolesFromCard(
  raw: z.input<typeof saveSchema>,
): Promise<OrganizerRolesResult> {
  const parsed = saveSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, message: "Revisa los roles de los organizadores" };
  }
  const input = parsed.data;
  const actor = await requireBoardAccess(input.boardId);

  let competitionId: number | null;
  try {
    competitionId = await dutiesCardCompetition(input.boardId, input.cardId);
  } catch {
    return { ok: false, message: "No se pudieron guardar los roles" };
  }
  if (!competitionId) {
    return {
      ok: false,
      message: "Este tablero no está ligado a una competencia",
    };
  }

  const { allowed } = await consumeRateLimit({
    key: `boards:organizer-roles:user:${actor.id}`,
    windowMs: 10 * 60 * 1000,
    max: 120,
  });
  if (!allowed) {
    return {
      ok: false,
      message: "Espera unos minutos antes de seguir editando los roles",
    };
  }

  try {
    const organizers = await saveCompetitionOrganizerRoles(
      db,
      competitionId,
      input.roles,
    );
    await recordCardActivity(db, {
      cardId: input.cardId,
      actorId: actor.id,
      action: "card_updated",
      details: {
        tool: "organizer_roles",
        summary: "actualizó los roles de organizadores",
      },
    });
    log.info("boards.organizer_roles_saved", {
      boardId: input.boardId,
      competitionId,
      actorId: actor.id,
      count: input.roles.length,
    });
    await touchBoardUpdatedAt(input.boardId);
    revalidatePath(`/boards/${input.boardId}`);
    return { ok: true, data: { organizers } };
  } catch (error) {
    if (error instanceof OrganizerRolesError) {
      return { ok: false, message: error.message };
    }
    log.error("boards.organizer_roles_save_failed", {
      boardId: input.boardId,
      competitionId,
      actorId: actor.id,
      error: error instanceof Error ? error.message : String(error),
    });
    return { ok: false, message: "No se pudieron guardar los roles" };
  }
}

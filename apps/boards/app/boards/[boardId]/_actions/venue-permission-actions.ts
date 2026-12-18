"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { db } from "@workspace/db";
import { recordCardActivity } from "@workspace/db/card-activity";
import { consumeRateLimit } from "@workspace/db/rate-limit";
import { boards, competitions } from "@workspace/db/schema";
import { log } from "@workspace/server/log";

import { canAccessBoard } from "@/lib/boards";
import { requireSessionOrUnauthorized } from "@/lib/session";
import {
  assertCardOnBoard,
  requireBoardAccess,
  touchBoardUpdatedAt,
} from "../_lib/board-access";
import {
  BOARDS_TOOLS_DENIED_MESSAGE,
  boardHasToolsBeta,
  boardsToolsBetaDenial,
} from "../_lib/boards-tools-beta";
import { isVenuePermissionCard } from "../_lib/venue-permission-card";

export type VenuePermissionData = {
  venueName: string | null;
  venueAddress: string | null;
  venueMapsUrl: string | null;
  venueContactName: string | null;
  venueFurnitureExtras: string | null;
  venueTerms: string | null;
};

export type VenuePermissionResult =
  | { ok: true; data: VenuePermissionData | null }
  | { ok: false; message: string };

export type VenuePermissionMutationResult =
  | { ok: true; message: string; data: VenuePermissionData }
  | { ok: false; message: string };

async function venueCardCompetition(boardId: number, cardId: number) {
  const card = await assertCardOnBoard(boardId, cardId);
  if (!isVenuePermissionCard(card.title)) {
    throw new Error("Esta tarjeta no maneja los datos de la sede");
  }
  const board = await db.query.boards.findFirst({
    where: eq(boards.id, boardId),
    columns: { competitionId: true },
  });
  return board?.competitionId ?? null;
}

async function loadData(
  competitionId: number,
): Promise<VenuePermissionData | null> {
  const row = await db.query.competitions.findFirst({
    where: eq(competitions.id, competitionId),
    columns: {
      venueName: true,
      venueAddress: true,
      venueMapsUrl: true,
      venueContactName: true,
      venueFurnitureExtras: true,
      venueTerms: true,
    },
  });
  if (!row) return null;
  return {
    venueName: row.venueName,
    venueAddress: row.venueAddress,
    venueMapsUrl: row.venueMapsUrl,
    venueContactName: row.venueContactName,
    venueFurnitureExtras: row.venueFurnitureExtras,
    venueTerms: row.venueTerms,
  };
}

export async function loadVenuePermissionCard(input: {
  boardId: number;
  cardId: number;
}): Promise<VenuePermissionResult> {
  const session = await requireSessionOrUnauthorized();
  if (!(await canAccessBoard(session.user, input.boardId))) {
    return { ok: false, message: "No tienes acceso a este tablero" };
  }
  if (!(await boardHasToolsBeta(input.boardId))) {
    return { ok: false, message: BOARDS_TOOLS_DENIED_MESSAGE };
  }
  const competitionId = await venueCardCompetition(
    input.boardId,
    input.cardId,
  );
  if (!competitionId) return { ok: true, data: null };
  return { ok: true, data: await loadData(competitionId) };
}

function isValidHttpUrl(value: string) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

const saveSchema = z.object({
  boardId: z.number().int().positive(),
  cardId: z.number().int().positive(),
  venueName: z.string().trim().max(200),
  venueAddress: z.string().trim().max(500),
  venueMapsUrl: z.string().trim().max(500),
  venueContactName: z.string().trim().max(200),
  venueFurnitureExtras: z.string().trim().max(2000),
  venueTerms: z.string().trim().max(2000),
});

export async function saveVenuePermissionFromCard(input: {
  boardId: number;
  cardId: number;
  venueName: string;
  venueAddress: string;
  venueMapsUrl: string;
  venueContactName: string;
  venueFurnitureExtras: string;
  venueTerms: string;
}): Promise<VenuePermissionMutationResult> {
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Datos de la sede inválidos" };
  }

  const venueMapsUrl = parsed.data.venueMapsUrl.trim() || null;
  if (venueMapsUrl && !isValidHttpUrl(venueMapsUrl)) {
    return {
      ok: false,
      message: "El enlace de Google Maps debe empezar con https:// o http://",
    };
  }

  try {
    const actor = await requireBoardAccess(parsed.data.boardId);
    const betaDenied = await boardsToolsBetaDenial(parsed.data.boardId);
    if (betaDenied) {
      return { ok: false, message: betaDenied };
    }
    const competitionId = await venueCardCompetition(
      parsed.data.boardId,
      parsed.data.cardId,
    );
    if (!competitionId) {
      return {
        ok: false,
        message: "Este tablero no está ligado a una competencia",
      };
    }

    const { allowed } = await consumeRateLimit({
      key: `boards:venue-permission:user:${actor.id}`,
      windowMs: 10 * 60 * 1000,
      max: 60,
    });
    if (!allowed) {
      return {
        ok: false,
        message: "Demasiados cambios; espera un momento e inténtalo de nuevo",
      };
    }

    await db
      .update(competitions)
      .set({
        venueName: parsed.data.venueName.trim() || null,
        venueAddress: parsed.data.venueAddress.trim() || null,
        venueMapsUrl,
        venueContactName: parsed.data.venueContactName.trim() || null,
        venueFurnitureExtras: parsed.data.venueFurnitureExtras.trim() || null,
        venueTerms: parsed.data.venueTerms.trim() || null,
        updatedAt: new Date(),
      })
      .where(eq(competitions.id, competitionId));

    await recordCardActivity(db, {
      cardId: parsed.data.cardId,
      actorId: actor.id,
      action: "card_updated",
      details: {
        tool: "venue_permission",
        summary: "guardó los datos de la sede",
      },
    });

    const data = await loadData(competitionId);
    if (!data) {
      return { ok: false, message: "No se pudieron recargar los datos de la sede" };
    }

    await touchBoardUpdatedAt(parsed.data.boardId);
    revalidatePath(`/boards/${parsed.data.boardId}`);
    log.info("boards.venue_permission.saved", {
      boardId: parsed.data.boardId,
      competitionId,
      userId: actor.id,
    });

    return { ok: true, message: "Datos de la sede guardados", data };
  } catch (error) {
    log.error("boards.venue_permission.save_failed", {
      boardId: input.boardId,
      error: error instanceof Error ? error.message : String(error),
    });
    return { ok: false, message: "No se pudieron guardar los datos de la sede" };
  }
}

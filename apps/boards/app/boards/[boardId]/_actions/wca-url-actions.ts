"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@workspace/db";
import { recordCardActivity } from "@workspace/db/card-activity";
import { consumeRateLimit } from "@workspace/db/rate-limit";
import { boards, competitions } from "@workspace/db/schema";
import {
  fetchWcaCompetition,
  normalizeWcaCompetitionUrl,
  syncCompetitionFromWca,
} from "@workspace/social";

import { autoMoveCardToHecho } from "../_lib/auto-move-card";
import {
  assertCardOnBoard,
  requireBoardAccess,
  touchBoardUpdatedAt,
} from "../_lib/board-access";

export type SaveCompetitionWcaUrlResult =
  | {
      ok: true;
      message: string;
      wcaCompetitionUrl: string | null;
      isPublic: boolean;
    }
  | { ok: false; message: string };

export async function saveCompetitionWcaUrl(input: {
  boardId: number;
  cardId: number;
  wcaCompetitionUrl: string;
}): Promise<SaveCompetitionWcaUrlResult> {
  const actor = await requireBoardAccess(input.boardId);
  await assertCardOnBoard(input.boardId, input.cardId);

  const board = await db.query.boards.findFirst({
    where: eq(boards.id, input.boardId),
    columns: { competitionId: true },
  });

  if (!board?.competitionId) {
    return {
      ok: false,
      message: "Este tablero no está ligado a una competencia",
    };
  }

  const rawUrl = input.wcaCompetitionUrl.trim();
  let wcaCompetitionUrl: string | null = null;
  let isPublic = false;

  if (rawUrl) {
    const normalized = normalizeWcaCompetitionUrl(rawUrl);
    const wca = await fetchWcaCompetition(normalized);
    if (wca.ok) {
      wcaCompetitionUrl = wca.competition.url;
      isPublic = true;
    } else if (wca.reason === "invalid_url") {
      return { ok: false, message: wca.message };
    } else {
      // The WCA API hides competitions until they're public; the URL stays the same.
      wcaCompetitionUrl = normalized;
    }
  }

  await db
    .update(competitions)
    .set({
      wcaCompetitionUrl,
      updatedAt: new Date(),
    })
    .where(eq(competitions.id, board.competitionId));

  await recordCardActivity(db, {
    cardId: input.cardId,
    actorId: actor.id,
    action: "card_updated",
    details: {
      tool: "wca_url",
      summary: !wcaCompetitionUrl
        ? "eliminó la URL de la WCA"
        : isPublic
          ? "guardó la URL de la WCA"
          : "guardó la URL de la WCA (aún sin publicar)",
    },
  });

  if (wcaCompetitionUrl && isPublic) {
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
    message: !wcaCompetitionUrl
      ? "URL de la WCA eliminada"
      : isPublic
        ? "URL de la WCA guardada"
        : "URL guardada. Aún no es pública en la WCA; se verificará al anunciar.",
    wcaCompetitionUrl,
    isPublic,
  };
}

export type SyncWcaFromCardResult =
  | { ok: true; message: string }
  | { ok: false; message: string };

/**
 * Pulls the public WCA data (name, dates, capacity, events, venue, delegates,
 * organizers) into the linked competition. Only for announced competitions.
 */
export async function syncCompetitionFromWcaFromCard(input: {
  boardId: number;
  cardId: number;
}): Promise<SyncWcaFromCardResult> {
  const actor = await requireBoardAccess(input.boardId);
  await assertCardOnBoard(input.boardId, input.cardId);

  const board = await db.query.boards.findFirst({
    where: eq(boards.id, input.boardId),
    columns: { competitionId: true },
  });
  if (!board?.competitionId) {
    return {
      ok: false,
      message: "Este tablero no está ligado a una competencia",
    };
  }

  const { allowed } = await consumeRateLimit({
    key: `boards:wca-sync:user:${actor.id}`,
    windowMs: 10 * 60 * 1000,
    max: 20,
  });
  if (!allowed) {
    return {
      ok: false,
      message: "Demasiados cambios; espera un momento e inténtalo de nuevo",
    };
  }

  const result = await syncCompetitionFromWca({
    competitionId: board.competitionId,
    actorId: actor.id,
    requireAnnounced: true,
  });
  if (!result.ok) {
    return { ok: false, message: result.message };
  }

  await recordCardActivity(db, {
    cardId: input.cardId,
    actorId: actor.id,
    action: "card_updated",
    details: {
      tool: "wca_sync",
      summary: "sincronizó la competencia con la WCA",
    },
  });
  await touchBoardUpdatedAt(input.boardId);
  revalidatePath(`/boards/${input.boardId}`);
  return { ok: true, message: result.message };
}

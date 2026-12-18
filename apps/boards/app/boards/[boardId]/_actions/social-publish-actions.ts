"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@workspace/db";
import {
  APPROVED_LIST_TITLE,
  moveCompetitionCardToList,
} from "@workspace/db/board-card-move";
import { recordCardActivity } from "@workspace/db/card-activity";
import { SOCIAL_PUBLISH_CARD_TITLE } from "@workspace/db/data/ams-board-template";
import {
  boardLists,
  boards,
  cardAttachments,
  cards,
  competitions,
} from "@workspace/db/schema";
import {
  completeCompetitionInstagramPublish,
  markCompetitionSocialPublishedManually,
  retryCompetitionSocialPublish,
  type CompetitionSocialMutationResult,
} from "@workspace/social";

import {
  assertCardOnBoard,
  requireBoardAccess,
  touchBoardUpdatedAt,
} from "../_lib/board-access";
import { requireDelegate } from "@/lib/session";

async function moveSocialCardToAprobado(
  competitionId: number,
  actorId: string,
) {
  await moveCompetitionCardToList(db, {
    competitionId,
    titles: [SOCIAL_PUBLISH_CARD_TITLE],
    listTitle: APPROVED_LIST_TITLE,
    actorId,
  });
}

export type SaveCompetitionSocialFieldsResult =
  | { ok: true; message: string }
  | { ok: false; message: string };

async function recordSocialCardActivity(
  boardId: number,
  actorId: string,
  summary: string,
) {
  const boardCards = await db
    .select({ id: cards.id, title: cards.title })
    .from(cards)
    .innerJoin(boardLists, eq(cards.listId, boardLists.id))
    .where(eq(boardLists.boardId, boardId));
  const match = boardCards.find(
    (card) => card.title.trim() === SOCIAL_PUBLISH_CARD_TITLE,
  );
  if (!match) return;
  await recordCardActivity(db, {
    cardId: match.id,
    actorId,
    action: "card_updated",
    details: { tool: "social_publish", summary },
  });
}

export async function saveCompetitionSocialFields(input: {
  boardId: number;
  cardId: number;
  customText: string;
  tags: string;
  flyerUrl: string | null;
}): Promise<SaveCompetitionSocialFieldsResult> {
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

  const customText = input.customText.trim() || null;
  const tags = input.tags.trim() || null;
  const flyerUrl = input.flyerUrl?.trim() || null;

  await db
    .update(competitions)
    .set({
      socialCustomText: customText,
      socialTags: tags,
      socialFlyerUrl: flyerUrl,
      updatedAt: new Date(),
    })
    .where(eq(competitions.id, board.competitionId));

  if (flyerUrl) {
    const existing = await db.query.cardAttachments.findFirst({
      where: (a, { and, eq: eqa }) =>
        and(eqa(a.cardId, input.cardId), eqa(a.name, "Flyer redes")),
      columns: { id: true },
    });

    if (existing) {
      await db
        .update(cardAttachments)
        .set({ url: flyerUrl, name: "Flyer redes" })
        .where(eq(cardAttachments.id, existing.id));
    } else {
      await db.insert(cardAttachments).values({
        cardId: input.cardId,
        name: "Flyer redes",
        url: flyerUrl,
      });
    }
  }

  await recordCardActivity(db, {
    cardId: input.cardId,
    actorId: actor.id,
    action: "card_updated",
    details: {
      tool: "social_publish",
      summary: "guardó los datos de publicación en redes",
    },
  });

  await touchBoardUpdatedAt(input.boardId);
  revalidatePath(`/boards/${input.boardId}`);
  return { ok: true, message: "Datos de publicación guardados" };
}

async function requireDelegateBoardCompetition(boardId: number) {
  const authResult = await requireDelegate();
  if (!authResult.ok) {
    return { ok: false as const, message: authResult.message };
  }

  const board = await db.query.boards.findFirst({
    where: eq(boards.id, boardId),
    columns: { competitionId: true },
  });

  if (!board?.competitionId) {
    return {
      ok: false as const,
      message: "Este tablero no está ligado a una competencia",
    };
  }

  return {
    ok: true as const,
    competitionId: board.competitionId,
    actorId: authResult.session.user.id,
  };
}

async function revalidateBoardSocial(boardId: number) {
  await touchBoardUpdatedAt(boardId);
  revalidatePath(`/boards/${boardId}`);
}

export async function retryBoardCompetitionSocialPublish(
  boardId: number,
): Promise<CompetitionSocialMutationResult> {
  const gate = await requireDelegateBoardCompetition(boardId);
  if (!gate.ok) {
    return { ok: false, message: gate.message };
  }

  const result = await retryCompetitionSocialPublish(gate.competitionId);
  if (result.ok) {
    await recordSocialCardActivity(
      boardId,
      gate.actorId,
      "publicó el anuncio en redes",
    );
    await moveSocialCardToAprobado(gate.competitionId, gate.actorId);
    await revalidateBoardSocial(boardId);
  }
  return result;
}

export async function completeBoardCompetitionInstagramPublish(
  boardId: number,
): Promise<CompetitionSocialMutationResult> {
  const gate = await requireDelegateBoardCompetition(boardId);
  if (!gate.ok) {
    return { ok: false, message: gate.message };
  }

  const result = await completeCompetitionInstagramPublish(gate.competitionId);
  if (result.ok) {
    await recordSocialCardActivity(
      boardId,
      gate.actorId,
      "completó la publicación en Instagram",
    );
    await moveSocialCardToAprobado(gate.competitionId, gate.actorId);
    await revalidateBoardSocial(boardId);
  }
  return result;
}

export async function markBoardCompetitionSocialManual(
  boardId: number,
): Promise<CompetitionSocialMutationResult> {
  const gate = await requireDelegateBoardCompetition(boardId);
  if (!gate.ok) {
    return { ok: false, message: gate.message };
  }

  const result = await markCompetitionSocialPublishedManually(
    gate.competitionId,
  );
  if (result.ok) {
    await recordSocialCardActivity(
      boardId,
      gate.actorId,
      "marcó la publicación en redes como hecha manualmente",
    );
    await moveSocialCardToAprobado(gate.competitionId, gate.actorId);
    await revalidateBoardSocial(boardId);
  }
  return result;
}

"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@workspace/db";
import { recordCardActivity } from "@workspace/db/card-activity";
import {
  DELEGATE_ONLY_CARD_TITLES,
  isDelegateOnlyCard,
  ORGANIZER_DUTIES_CARD_TITLE,
} from "@workspace/db/data/ams-board-template";
import { syncOrganizerDutiesChecklist } from "@workspace/db/organizer-duties-checklist";
import { boards, checklistItems, checklists } from "@workspace/db/schema";

import {
  assertCardOnBoard,
  assertChecklistItemOnBoard,
  assertChecklistOnBoard,
  requireBoardAccess,
  touchBoardUpdatedAt,
} from "../_lib/board-access";

async function assertCanEditCardChecklists(
  cardTitle: string,
  actorRole: string,
) {
  if (isDelegateOnlyCard(cardTitle) && actorRole !== "delegate") {
    const lockedTitle =
      [...DELEGATE_ONLY_CARD_TITLES].find(
        (title) => title === cardTitle.trim(),
      ) ?? cardTitle.trim();
    throw new Error(
      `Solo un delegado puede editar la checklist de ${lockedTitle}`,
    );
  }
}

export async function toggleChecklistItemAction(input: {
  boardId: number;
  itemId: number;
  done: boolean;
}) {
  const actor = await requireBoardAccess(input.boardId);
  const item = await assertChecklistItemOnBoard(input.boardId, input.itemId);
  await assertCanEditCardChecklists(
    item.checklist?.card?.title ?? "",
    actor.role,
  );

  await db
    .update(checklistItems)
    .set({ done: input.done })
    .where(eq(checklistItems.id, input.itemId));

  const cardId = item.checklist?.card?.id;
  if (cardId != null) {
    await recordCardActivity(db, {
      cardId,
      actorId: actor.id,
      action: "checklist_item_toggled",
      details: {
        checklistItemId: input.itemId,
        title: item.title,
        done: input.done,
      },
    });
  }

  await touchBoardUpdatedAt(input.boardId);
  revalidatePath(`/boards/${input.boardId}`);
}

export async function addChecklistItemAction(input: {
  boardId: number;
  checklistId: number;
  title: string;
}) {
  const actor = await requireBoardAccess(input.boardId);
  const checklist = await assertChecklistOnBoard(
    input.boardId,
    input.checklistId,
  );
  await assertCanEditCardChecklists(checklist.card?.title ?? "", actor.role);

  const existing = await db.query.checklistItems.findMany({
    where: eq(checklistItems.checklistId, input.checklistId),
    columns: { position: true },
  });
  const nextPosition =
    existing.reduce((max, item) => Math.max(max, item.position), -1) + 1;

  await db.insert(checklistItems).values({
    checklistId: input.checklistId,
    title: input.title.trim(),
    done: false,
    position: nextPosition,
  });

  await touchBoardUpdatedAt(input.boardId);
  revalidatePath(`/boards/${input.boardId}`);
}

export async function addChecklistAction(input: {
  boardId: number;
  cardId: number;
  title: string;
}) {
  const actor = await requireBoardAccess(input.boardId);
  const card = await assertCardOnBoard(input.boardId, input.cardId);
  await assertCanEditCardChecklists(card.title, actor.role);

  await db.insert(checklists).values({
    cardId: input.cardId,
    title: input.title.trim() || "Checklist",
    position: 0,
  });

  await touchBoardUpdatedAt(input.boardId);
  revalidatePath(`/boards/${input.boardId}`);
}

export async function deleteChecklistAction(input: {
  boardId: number;
  checklistId: number;
}) {
  const actor = await requireBoardAccess(input.boardId);
  const checklist = await assertChecklistOnBoard(
    input.boardId,
    input.checklistId,
  );
  await assertCanEditCardChecklists(checklist.card?.title ?? "", actor.role);

  await db.delete(checklists).where(eq(checklists.id, input.checklistId));

  await touchBoardUpdatedAt(input.boardId);
  revalidatePath(`/boards/${input.boardId}`);
}

/** Backfill / rename managed organizer-duties checklist items when the card opens. */
export async function ensureOrganizerDutiesChecklistAction(input: {
  boardId: number;
  cardId: number;
}) {
  const actor = await requireBoardAccess(input.boardId);
  const card = await assertCardOnBoard(input.boardId, input.cardId);

  if (card.title.trim() !== ORGANIZER_DUTIES_CARD_TITLE) {
    return { changed: false };
  }

  const board = await db.query.boards.findFirst({
    where: eq(boards.id, input.boardId),
    columns: { competitionId: true },
  });
  if (!board?.competitionId) {
    return { changed: false };
  }

  const { changed } = await syncOrganizerDutiesChecklist(
    db,
    board.competitionId,
    actor.id,
  );

  if (changed) {
    await touchBoardUpdatedAt(input.boardId);
  revalidatePath(`/boards/${input.boardId}`);
  }

  return { changed };
}

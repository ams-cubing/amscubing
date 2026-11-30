"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@workspace/db";
import { ORGANIZER_DUTIES_CARD_TITLE } from "@workspace/db/data/ams-board-template";
import { syncOrganizerDutiesChecklist } from "@workspace/db/organizer-duties-checklist";
import { boards, checklistItems, checklists } from "@workspace/db/schema";

import {
  assertCardOnBoard,
  assertChecklistItemOnBoard,
  assertChecklistOnBoard,
  requireBoardAccess,
} from "../_lib/board-access";

export async function toggleChecklistItemAction(input: {
  boardId: number;
  itemId: number;
  done: boolean;
}) {
  await requireBoardAccess(input.boardId);
  await assertChecklistItemOnBoard(input.boardId, input.itemId);

  await db
    .update(checklistItems)
    .set({ done: input.done })
    .where(eq(checklistItems.id, input.itemId));

  revalidatePath(`/boards/${input.boardId}`);
}

export async function addChecklistItemAction(input: {
  boardId: number;
  checklistId: number;
  title: string;
}) {
  await requireBoardAccess(input.boardId);
  await assertChecklistOnBoard(input.boardId, input.checklistId);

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

  revalidatePath(`/boards/${input.boardId}`);
}

export async function addChecklistAction(input: {
  boardId: number;
  cardId: number;
  title: string;
}) {
  await requireBoardAccess(input.boardId);
  await assertCardOnBoard(input.boardId, input.cardId);

  await db.insert(checklists).values({
    cardId: input.cardId,
    title: input.title.trim() || "Checklist",
    position: 0,
  });

  revalidatePath(`/boards/${input.boardId}`);
}

export async function deleteChecklistAction(input: {
  boardId: number;
  checklistId: number;
}) {
  await requireBoardAccess(input.boardId);
  await assertChecklistOnBoard(input.boardId, input.checklistId);

  await db.delete(checklists).where(eq(checklists.id, input.checklistId));

  revalidatePath(`/boards/${input.boardId}`);
}

/** Backfill / rename managed organizer-duties checklist items when the card opens. */
export async function ensureOrganizerDutiesChecklistAction(input: {
  boardId: number;
  cardId: number;
}) {
  await requireBoardAccess(input.boardId);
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
  );

  if (changed) {
    revalidatePath(`/boards/${input.boardId}`);
  }

  return { changed };
}

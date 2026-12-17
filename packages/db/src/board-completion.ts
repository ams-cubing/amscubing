import { eq } from "drizzle-orm";

import {
  APPROVED_LIST_TITLE,
  isListTitle,
  RESOURCES_LIST_TITLE,
} from "./board-readiness-labels";
import { db } from "./index";
import { boardLists, boards, cards } from "./schema";

type DbOrTx = Pick<typeof db, "select" | "update" | "query">;

export type BoardCompletionSyncResult = {
  boardId: number;
  /** True when every non-Recursos card is in Aprobado. */
  shouldBeCompleted: boolean;
  /** Whether completedAt/archivedAt changed. */
  changed: boolean;
  completed: boolean;
};

/**
 * Pure check used by tests: workflow cards = not Recursos.
 * Empty workflow set does not complete the board.
 */
export function shouldBoardBeCompleted(
  rows: { listTitle: string }[],
): boolean {
  const workflow = rows.filter(
    (row) => !isListTitle(row.listTitle, RESOURCES_LIST_TITLE),
  );
  if (workflow.length === 0) return false;
  return workflow.every((row) =>
    isListTitle(row.listTitle, APPROVED_LIST_TITLE),
  );
}

/**
 * When every non-Recursos card is in Aprobado, set completedAt + archivedAt.
 * If a workflow card leaves Aprobado, clear both so the board is active again.
 */
export async function syncBoardCompletionState(
  dbx: DbOrTx,
  boardId: number,
): Promise<BoardCompletionSyncResult> {
  const board = await dbx.query.boards.findFirst({
    where: eq(boards.id, boardId),
    columns: { id: true, completedAt: true, archivedAt: true },
  });
  if (!board) {
    return {
      boardId,
      shouldBeCompleted: false,
      changed: false,
      completed: false,
    };
  }

  const rows = await dbx
    .select({
      listTitle: boardLists.title,
    })
    .from(cards)
    .innerJoin(boardLists, eq(boardLists.id, cards.listId))
    .where(eq(boardLists.boardId, boardId));

  const shouldBeCompleted = shouldBoardBeCompleted(rows);
  const isCompleted = board.completedAt != null;

  if (shouldBeCompleted && !isCompleted) {
    const now = new Date();
    await dbx
      .update(boards)
      .set({
        completedAt: now,
        archivedAt: now,
        updatedAt: now,
      })
      .where(eq(boards.id, boardId));
    return {
      boardId,
      shouldBeCompleted: true,
      changed: true,
      completed: true,
    };
  }

  if (!shouldBeCompleted && isCompleted) {
    const now = new Date();
    await dbx
      .update(boards)
      .set({
        completedAt: null,
        archivedAt: null,
        updatedAt: now,
      })
      .where(eq(boards.id, boardId));
    return {
      boardId,
      shouldBeCompleted: false,
      changed: true,
      completed: false,
    };
  }

  return {
    boardId,
    shouldBeCompleted,
    changed: false,
    completed: isCompleted,
  };
}

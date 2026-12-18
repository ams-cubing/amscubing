import { and, eq, isNull } from "drizzle-orm";

import {
  APPROVED_LIST_TITLE,
  isListTitle,
  RESOURCES_LIST_TITLE,
} from "./board-readiness-labels";
import {
  applyStatusTransition,
  getTransition,
} from "./competition-transitions";
import { db } from "./index";
import type { AppUrls } from "./notifications";
import { boardLists, boards, cards, competitions, logs } from "./schema";

type DbOrTx = Pick<typeof db, "select" | "update" | "query" | "insert">;

export type SyncBoardCompletionOptions = {
  actorId?: string | null;
  urls?: AppUrls;
};

export type BoardCompletionSyncResult = {
  boardId: number;
  /** True when every non-Recursos card is in Aprobado. */
  shouldBeCompleted: boolean;
  /** Whether completedAt/archivedAt changed. */
  changed: boolean;
  completed: boolean;
  /** Whether the linked competition was marked as celebrated. */
  celebrated: boolean;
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
 * When every non-Recursos card is in Aprobado, set completedAt + archivedAt
 * and mark the linked competition as celebrated (if eligible).
 * If a workflow card leaves Aprobado, clear both so the board is active again.
 */
export async function syncBoardCompletionState(
  dbx: DbOrTx,
  boardId: number,
  options?: SyncBoardCompletionOptions,
): Promise<BoardCompletionSyncResult> {
  const board = await dbx.query.boards.findFirst({
    where: eq(boards.id, boardId),
    columns: {
      id: true,
      competitionId: true,
      completedAt: true,
      archivedAt: true,
    },
  });
  if (!board) {
    return {
      boardId,
      shouldBeCompleted: false,
      changed: false,
      completed: false,
      celebrated: false,
    };
  }

  const rows = await dbx
    .select({
      listTitle: boardLists.title,
    })
    .from(cards)
    .innerJoin(boardLists, eq(boardLists.id, cards.listId))
    .where(and(eq(boardLists.boardId, boardId), isNull(cards.archivedAt)));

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

    let celebrated = false;
    if (board.competitionId != null) {
      const competition = await dbx.query.competitions.findFirst({
        where: eq(competitions.id, board.competitionId),
        columns: {
          id: true,
          statusPublic: true,
          statusInternal: true,
        },
      });
      if (
        competition &&
        getTransition("celebrate").canApply({
          statusPublic: competition.statusPublic,
          statusInternal: competition.statusInternal,
        })
      ) {
        if (options?.actorId && options?.urls) {
          await applyStatusTransition(
            dbx as Parameters<typeof applyStatusTransition>[0],
            {
              competitionId: board.competitionId,
              actorId: options.actorId,
              transitionId: "celebrate",
              source: "board_readiness",
              suggestionKind: "celebrated",
              urls: options.urls,
              extraLogDetails: { trigger: "board_completed" },
            },
          );
        } else {
          await dbx
            .update(competitions)
            .set({
              statusPublic: "announced",
              statusInternal: "celebrated",
              updatedAt: now,
            })
            .where(eq(competitions.id, board.competitionId));
          if (options?.actorId) {
            await dbx.insert(logs).values({
              action: "update_competition",
              targetType: "competition",
              targetId: String(board.competitionId),
              actorId: options.actorId,
              details: {
                transitionId: "celebrate",
                statusPublic: "announced",
                statusInternal: "celebrated",
                previousStatusPublic: competition.statusPublic,
                previousStatusInternal: competition.statusInternal,
                source: "board_readiness",
                suggestionKind: "celebrated",
                trigger: "board_completed",
              },
            });
          }
        }
        celebrated = true;
      }
    }

    return {
      boardId,
      shouldBeCompleted: true,
      changed: true,
      completed: true,
      celebrated,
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
      celebrated: false,
    };
  }

  return {
    boardId,
    shouldBeCompleted,
    changed: false,
    completed: isCompleted,
    celebrated: false,
  };
}

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@workspace/db";
import {
  HECHO_LIST_TITLE,
  moveBoardCardToList,
  type MoveCompetitionCardResult,
} from "@workspace/db/board-card-move";
import { isCompetitionOrganizer } from "@workspace/db/notifications";
import { boards } from "@workspace/db/schema";

import { notifyHechoReview } from "@/lib/board-notifications";
import { getBoardsUrl, getCalendarUrl } from "@/lib/urls";

type DbOrTx = Pick<typeof db, "select" | "update" | "query" | "insert">;

/**
 * Move a board card to Hecho after a workflow completion.
 * Optionally notifies delegates when an organizer completed the work
 * (skip when the action already notifies, e.g. budget/equipment submit).
 */
export async function autoMoveCardToHecho(input: {
  dbx?: DbOrTx;
  boardId: number;
  cardId: number;
  actor: { id: string; name: string | null; role?: string };
  /** When true, notify delegates that the card is ready for review. */
  notifyReview?: boolean;
}): Promise<MoveCompetitionCardResult> {
  const dbx = input.dbx ?? db;
  const moved = await moveBoardCardToList(dbx, {
    boardId: input.boardId,
    cardId: input.cardId,
    listTitle: HECHO_LIST_TITLE,
    actorId: input.actor.id,
  });

  if (moved.moved) {
    revalidatePath(`/boards/${input.boardId}`);
  }

  if (!moved.moved || !input.notifyReview) {
    return moved;
  }

  // Notifications run on the shared db client (needs insert), not the optional tx.
  const board = await db.query.boards.findFirst({
    where: eq(boards.id, input.boardId),
    columns: { competitionId: true },
    with: {
      competition: { columns: { city: true } },
    },
  });
  if (!board?.competitionId || !board.competition) {
    return moved;
  }

  const isOrganizer = await isCompetitionOrganizer(
    db,
    board.competitionId,
    input.actor.id,
  );
  if (!isOrganizer) {
    return moved;
  }

  await notifyHechoReview({
    boardId: input.boardId,
    cardId: input.cardId,
    cardTitle: moved.cardTitle,
    city: board.competition.city,
    competitionId: board.competitionId,
    actor: { id: input.actor.id, name: input.actor.name },
    urls: {
      calendarUrl: getCalendarUrl(),
      boardsUrl: getBoardsUrl(),
    },
  });

  return moved;
}

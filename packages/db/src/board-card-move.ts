import { and, eq, max } from "drizzle-orm";

import {
  APPROVED_LIST_TITLE,
  HACIENDO_LIST_TITLE,
  HECHO_LIST_TITLE,
  isListTitle,
  POR_HACER_LIST_TITLE,
  RESOURCES_LIST_TITLE,
} from "./board-readiness-labels";
import { recordCardActivity } from "./card-activity";
import { db } from "./index";
import { boardLists, boards, cards } from "./schema";

export {
  APPROVED_LIST_TITLE,
  HACIENDO_LIST_TITLE,
  HECHO_LIST_TITLE,
  POR_HACER_LIST_TITLE,
  RESOURCES_LIST_TITLE,
};

type DbOrTx = Pick<typeof db, "select" | "update" | "query" | "insert">;

export type CompetitionCardRef = {
  boardId: number;
  cardId: number;
  cardTitle: string;
  listId: number;
  listTitle: string;
};

export type MoveCompetitionCardResult =
  | { moved: false; reason: "no_board" | "no_card" | "no_list" | "resources" | "already_there" | "protected_approved" }
  | {
      moved: true;
      boardId: number;
      cardId: number;
      cardTitle: string;
      fromListTitle: string;
      toListTitle: string;
    };

/** Find the first card on a competition board whose title matches (trimmed). */
export async function findCompetitionCardByTitles(
  dbx: DbOrTx,
  competitionId: number,
  titles: string[],
): Promise<CompetitionCardRef | null> {
  const wanted = new Set(
    titles.map((title) => title.trim()).filter((title) => title.length > 0),
  );
  if (wanted.size === 0) return null;

  const board = await dbx.query.boards.findFirst({
    where: eq(boards.competitionId, competitionId),
    columns: { id: true },
  });
  if (!board) return null;

  const rows = await dbx
    .select({
      cardId: cards.id,
      cardTitle: cards.title,
      listId: cards.listId,
      listTitle: boardLists.title,
    })
    .from(cards)
    .innerJoin(boardLists, eq(boardLists.id, cards.listId))
    .where(eq(boardLists.boardId, board.id));

  const match = rows.find((row) => wanted.has(row.cardTitle.trim()));
  if (!match) return null;

  return {
    boardId: board.id,
    cardId: match.cardId,
    cardTitle: match.cardTitle,
    listId: match.listId,
    listTitle: match.listTitle,
  };
}

/**
 * Append a competition board card to a target list by title.
 * Skips Recursos. Does not demote from Aprobado unless `allowDowngrade`.
 */
export async function moveCompetitionCardToList(
  dbx: DbOrTx,
  input: {
    competitionId: number;
    titles: string[];
    listTitle: string;
    /** When true, allow leaving Aprobado (budget reject / equipment cancel). */
    allowDowngrade?: boolean;
    /** Who moved the card; omitted when the actor is unknown (shown as Sistema). */
    actorId?: string | null;
  },
): Promise<MoveCompetitionCardResult> {
  const card = await findCompetitionCardByTitles(
    dbx,
    input.competitionId,
    input.titles,
  );
  if (!card) {
    const board = await dbx.query.boards.findFirst({
      where: eq(boards.competitionId, input.competitionId),
      columns: { id: true },
    });
    return { moved: false, reason: board ? "no_card" : "no_board" };
  }

  if (isListTitle(card.listTitle, RESOURCES_LIST_TITLE)) {
    return { moved: false, reason: "resources" };
  }

  if (isListTitle(card.listTitle, input.listTitle)) {
    return { moved: false, reason: "already_there" };
  }

  if (
    isListTitle(card.listTitle, APPROVED_LIST_TITLE) &&
    !input.allowDowngrade
  ) {
    return { moved: false, reason: "protected_approved" };
  }

  const lists = await dbx
    .select({ id: boardLists.id, title: boardLists.title })
    .from(boardLists)
    .where(eq(boardLists.boardId, card.boardId));

  const target = lists.find((list) => isListTitle(list.title, input.listTitle));
  if (!target) {
    return { moved: false, reason: "no_list" };
  }

  const [positionRow] = await dbx
    .select({ maxPosition: max(cards.position) })
    .from(cards)
    .where(eq(cards.listId, target.id));

  const nextPosition = (positionRow?.maxPosition ?? -1) + 1;

  await dbx
    .update(cards)
    .set({ listId: target.id, position: nextPosition })
    .where(eq(cards.id, card.cardId));

  await recordCardActivity(dbx, {
    cardId: card.cardId,
    actorId: input.actorId,
    action: "moved_list",
    details: {
      fromListTitle: card.listTitle,
      toListTitle: target.title,
    },
  });

  return {
    moved: true,
    boardId: card.boardId,
    cardId: card.cardId,
    cardTitle: card.cardTitle,
    fromListTitle: card.listTitle,
    toListTitle: target.title,
  };
}

/** Move a card already identified by board + card id (same rules as above). */
export async function moveBoardCardToList(
  dbx: DbOrTx,
  input: {
    boardId: number;
    cardId: number;
    listTitle: string;
    allowDowngrade?: boolean;
    actorId?: string | null;
  },
): Promise<MoveCompetitionCardResult> {
  const [row] = await dbx
    .select({
      cardId: cards.id,
      cardTitle: cards.title,
      listId: cards.listId,
      listTitle: boardLists.title,
      boardId: boardLists.boardId,
    })
    .from(cards)
    .innerJoin(boardLists, eq(boardLists.id, cards.listId))
    .where(
      and(eq(cards.id, input.cardId), eq(boardLists.boardId, input.boardId)),
    )
    .limit(1);

  if (!row) {
    return { moved: false, reason: "no_card" };
  }

  if (isListTitle(row.listTitle, RESOURCES_LIST_TITLE)) {
    return { moved: false, reason: "resources" };
  }

  if (isListTitle(row.listTitle, input.listTitle)) {
    return { moved: false, reason: "already_there" };
  }

  if (
    isListTitle(row.listTitle, APPROVED_LIST_TITLE) &&
    !input.allowDowngrade
  ) {
    return { moved: false, reason: "protected_approved" };
  }

  const lists = await dbx
    .select({ id: boardLists.id, title: boardLists.title })
    .from(boardLists)
    .where(eq(boardLists.boardId, input.boardId));

  const target = lists.find((list) => isListTitle(list.title, input.listTitle));
  if (!target) {
    return { moved: false, reason: "no_list" };
  }

  const [positionRow] = await dbx
    .select({ maxPosition: max(cards.position) })
    .from(cards)
    .where(eq(cards.listId, target.id));

  await dbx
    .update(cards)
    .set({ listId: target.id, position: (positionRow?.maxPosition ?? -1) + 1 })
    .where(eq(cards.id, input.cardId));

  await recordCardActivity(dbx, {
    cardId: input.cardId,
    actorId: input.actorId,
    action: "moved_list",
    details: {
      fromListTitle: row.listTitle,
      toListTitle: target.title,
    },
  });

  return {
    moved: true,
    boardId: input.boardId,
    cardId: input.cardId,
    cardTitle: row.cardTitle,
    fromListTitle: row.listTitle,
    toListTitle: target.title,
  };
}

/** Convenience: move several title aliases for the same logical card. */
export async function moveCompetitionCardToHecho(
  dbx: DbOrTx,
  competitionId: number,
  titles: string[],
  actorId?: string | null,
) {
  return moveCompetitionCardToList(dbx, {
    competitionId,
    titles,
    listTitle: HECHO_LIST_TITLE,
    actorId,
  });
}

export async function moveCompetitionCardToAprobado(
  dbx: DbOrTx,
  competitionId: number,
  titles: string[],
  actorId?: string | null,
) {
  return moveCompetitionCardToList(dbx, {
    competitionId,
    titles,
    listTitle: APPROVED_LIST_TITLE,
    actorId,
  });
}

export async function moveCompetitionCardToHaciendo(
  dbx: DbOrTx,
  competitionId: number,
  titles: string[],
  actorId?: string | null,
) {
  return moveCompetitionCardToList(dbx, {
    competitionId,
    titles,
    listTitle: HACIENDO_LIST_TITLE,
    allowDowngrade: true,
    actorId,
  });
}

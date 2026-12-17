import { and, eq } from "drizzle-orm";

import {
  HACIENDO_LIST_TITLE,
  moveCompetitionCardToList,
} from "./board-card-move";
import {
  APPROVED_LIST_TITLE,
  HECHO_LIST_TITLE,
  isListTitle,
} from "./board-readiness-labels";
import {
  ORGANIZER_DUTIES_CARD_TITLE,
  ORGANIZER_DUTIES_CHECKLIST_TITLE,
} from "./data/ams-board-template";
import type { db } from "./index";
import {
  boardLists,
  boards,
  cards,
  checklistItems,
  checklists,
  competitionOrganizers,
  user,
} from "./schema";

type DbOrTx = Pick<
  typeof db,
  "select" | "insert" | "update" | "delete" | "query"
>;

export type OrganizerDutiesSyncResult = {
  changed: boolean;
  addedOrganizers: number;
};

export type OrganizerDutiesItem = {
  id: number;
  title: string;
  organizerUserId: string | null;
  position: number;
};

export type OrganizerDutiesOrganizer = {
  id: string;
  name: string;
};

export type OrganizerDutiesSyncPlan = {
  toDelete: number[];
  toUpdate: { id: number; title: string }[];
  toInsert: { title: string; organizerUserId: string; position: number }[];
};

/** Pure diff for managed organizer-duties checklist items. */
export function planOrganizerDutiesChecklistSync(
  items: OrganizerDutiesItem[],
  organizers: OrganizerDutiesOrganizer[],
): OrganizerDutiesSyncPlan {
  const managed = items.filter((item) => item.organizerUserId != null);
  const byUserId = new Map(
    managed.map((item) => [item.organizerUserId as string, item]),
  );
  const organizerIds = new Set(organizers.map((organizer) => organizer.id));

  const toDelete = managed
    .filter((item) => !organizerIds.has(item.organizerUserId as string))
    .map((item) => item.id);

  const toUpdate: OrganizerDutiesSyncPlan["toUpdate"] = [];
  const toInsert: OrganizerDutiesSyncPlan["toInsert"] = [];

  let nextPosition =
    items.reduce((max, item) => Math.max(max, item.position), -1) + 1;

  for (const organizer of organizers) {
    const existing = byUserId.get(organizer.id);
    if (existing) {
      if (existing.title !== organizer.name) {
        toUpdate.push({ id: existing.id, title: organizer.name });
      }
    } else {
      toInsert.push({
        title: organizer.name,
        organizerUserId: organizer.id,
        position: nextPosition,
      });
      nextPosition += 1;
    }
  }

  return { toDelete, toUpdate, toInsert };
}

/** Reopen duties when a new organizer appears after the card was done or approved. */
export function shouldReopenOrganizerDutiesCard(input: {
  addedOrganizers: number;
  listTitle: string;
}): boolean {
  if (input.addedOrganizers <= 0) return false;
  return (
    isListTitle(input.listTitle, HECHO_LIST_TITLE) ||
    isListTitle(input.listTitle, APPROVED_LIST_TITLE)
  );
}

async function reopenOrganizerDutiesCardIfNeeded(
  dbOrTx: DbOrTx,
  input: {
    competitionId: number;
    addedOrganizers: number;
    listTitle: string;
    actorId?: string | null;
  },
): Promise<boolean> {
  if (
    !shouldReopenOrganizerDutiesCard({
      addedOrganizers: input.addedOrganizers,
      listTitle: input.listTitle,
    })
  ) {
    return false;
  }

  const moved = await moveCompetitionCardToList(dbOrTx, {
    competitionId: input.competitionId,
    titles: [ORGANIZER_DUTIES_CARD_TITLE],
    listTitle: HACIENDO_LIST_TITLE,
    allowDowngrade: true,
    actorId: input.actorId,
  });

  return moved.moved;
}

/**
 * Ensures the “Formularios firmados” checklist on Responsabilidades del
 * Organizador has one item per competition organizer. No-op without a board/card.
 * If a new organizer is added while the card is in Hecho or Aprobado, it moves
 * back to Haciendo so the new form can be collected.
 */
export async function syncOrganizerDutiesChecklist(
  dbOrTx: DbOrTx,
  competitionId: number,
  actorId?: string | null,
): Promise<OrganizerDutiesSyncResult> {
  const unchanged: OrganizerDutiesSyncResult = {
    changed: false,
    addedOrganizers: 0,
  };

  const board = await dbOrTx.query.boards.findFirst({
    where: eq(boards.competitionId, competitionId),
    columns: { id: true },
  });
  if (!board) return unchanged;

  const [cardRow] = await dbOrTx
    .select({ id: cards.id, listTitle: boardLists.title })
    .from(cards)
    .innerJoin(boardLists, eq(boardLists.id, cards.listId))
    .where(
      and(
        eq(boardLists.boardId, board.id),
        eq(cards.title, ORGANIZER_DUTIES_CARD_TITLE),
      ),
    )
    .limit(1);

  if (!cardRow) return unchanged;

  let changed = false;
  let checklistId: number;
  let items: OrganizerDutiesItem[];

  const existingChecklist = await dbOrTx.query.checklists.findFirst({
    where: and(
      eq(checklists.cardId, cardRow.id),
      eq(checklists.title, ORGANIZER_DUTIES_CHECKLIST_TITLE),
    ),
    columns: { id: true },
    with: {
      items: {
        columns: {
          id: true,
          title: true,
          organizerUserId: true,
          position: true,
        },
      },
    },
  });

  if (existingChecklist) {
    checklistId = existingChecklist.id;
    items = existingChecklist.items;
  } else {
    const [created] = await dbOrTx
      .insert(checklists)
      .values({
        cardId: cardRow.id,
        title: ORGANIZER_DUTIES_CHECKLIST_TITLE,
        position: 0,
      })
      .returning({ id: checklists.id });

    if (!created) return unchanged;

    checklistId = created.id;
    items = [];
    changed = true;
  }

  const organizers = await dbOrTx
    .select({
      id: user.id,
      name: user.name,
    })
    .from(competitionOrganizers)
    .innerJoin(user, eq(user.id, competitionOrganizers.organizerUserId))
    .where(eq(competitionOrganizers.competitionId, competitionId));

  const plan = planOrganizerDutiesChecklistSync(items, organizers);

  if (
    plan.toDelete.length === 0 &&
    plan.toUpdate.length === 0 &&
    plan.toInsert.length === 0
  ) {
    return { changed, addedOrganizers: 0 };
  }

  for (const itemId of plan.toDelete) {
    await dbOrTx.delete(checklistItems).where(eq(checklistItems.id, itemId));
  }

  for (const update of plan.toUpdate) {
    await dbOrTx
      .update(checklistItems)
      .set({ title: update.title })
      .where(eq(checklistItems.id, update.id));
  }

  if (plan.toInsert.length > 0) {
    await dbOrTx.insert(checklistItems).values(
      plan.toInsert.map((item) => ({
        checklistId,
        title: item.title,
        done: false,
        position: item.position,
        organizerUserId: item.organizerUserId,
      })),
    );
  }

  const addedOrganizers = plan.toInsert.length;
  await reopenOrganizerDutiesCardIfNeeded(dbOrTx, {
    competitionId,
    addedOrganizers,
    listTitle: cardRow.listTitle,
    actorId,
  });

  return { changed: true, addedOrganizers };
}

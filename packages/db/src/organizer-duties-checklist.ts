import { and, eq } from "drizzle-orm";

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

/**
 * Ensures the “Formularios firmados” checklist on Responsabilidades del
 * Organizador has one item per competition organizer. No-op without a board/card.
 * Returns whether any row was created, updated, or deleted.
 */
export async function syncOrganizerDutiesChecklist(
  dbOrTx: DbOrTx,
  competitionId: number,
): Promise<{ changed: boolean }> {
  const board = await dbOrTx.query.boards.findFirst({
    where: eq(boards.competitionId, competitionId),
    columns: { id: true },
  });
  if (!board) return { changed: false };

  const [cardRow] = await dbOrTx
    .select({ id: cards.id })
    .from(cards)
    .innerJoin(boardLists, eq(boardLists.id, cards.listId))
    .where(
      and(
        eq(boardLists.boardId, board.id),
        eq(cards.title, ORGANIZER_DUTIES_CARD_TITLE),
      ),
    )
    .limit(1);

  if (!cardRow) return { changed: false };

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

    if (!created) return { changed: false };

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
    return { changed };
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

  return { changed: true };
}

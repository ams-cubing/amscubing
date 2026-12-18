"use server";

import { and, eq, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@workspace/db";
import { syncBoardCompletionState } from "@workspace/db/board-completion";
import {
  APPROVED_LIST_TITLE,
  HECHO_LIST_TITLE,
  RESOURCES_LIST_TITLE,
  isListTitle,
} from "@workspace/db/board-readiness";
import { recordCardActivity } from "@workspace/db/card-activity";
import {
  DELEGATE_ONLY_CARD_TITLES,
  isDelegateOnlyCard,
} from "@workspace/db/data/ams-board-template";
import {
  formatNotificationTitle,
  hrefForNotification,
  insertNotifications,
  isCompetitionOrganizer,
} from "@workspace/db/notifications";
import {
  boardLists,
  boards,
  cardMembers,
  cards,
  user,
} from "@workspace/db/schema";

import {
  maybeConfirmVenueFromApprovedCard,
  maybeNotifyReadinessSuggestion,
  notifyHechoReview,
} from "@/lib/board-notifications";
import {
  resolveBoardCompetitionLabel,
  sendBoardNotificationEmail,
} from "@/lib/board-emails";
import { getBoardsUrl, getCalendarUrl } from "@/lib/urls";
import { createCardSchema } from "@/app/_lib/validations";

import {
  assertCardOnBoard,
  assertCardsOnBoard,
  assertListOnBoard,
  assertUserAssignableToBoard,
  requireBoardAccess,
  touchBoardUpdatedAt,
} from "../_lib/board-access";
import { log } from "@workspace/server/log";

export async function moveCardAction(input: {
  boardId: number;
  cardId: number;
  toListId: number;
  toPosition: number;
  orderedCardIdsInTargetList: number[];
}) {
  const actor = await requireBoardAccess(input.boardId);

  const card = await assertCardOnBoard(input.boardId, input.cardId);
  const list = await assertListOnBoard(input.boardId, input.toListId);

  await assertCardsOnBoard(
    input.boardId,
    input.orderedCardIdsInTargetList.filter((id) => id !== input.cardId),
  );

  const fromListTitle = card.list?.title ?? "";
  const toListTitle = list.title;

  if (isListTitle(fromListTitle, RESOURCES_LIST_TITLE)) {
    throw new Error("Las tarjetas de Recursos no se pueden mover");
  }

  if (isDelegateOnlyCard(card.title) && actor.role !== "delegate") {
    const lockedTitle =
      [...DELEGATE_ONLY_CARD_TITLES].find(
        (title) => title.trim() === card.title.trim(),
      ) ?? card.title.trim();
    throw new Error(`Solo un delegado puede mover ${lockedTitle}`);
  }

  if (
    isListTitle(toListTitle, APPROVED_LIST_TITLE) &&
    actor.role !== "delegate"
  ) {
    throw new Error("Solo un delegado puede mover tarjetas a Aprobado");
  }

  const movedIntoHecho =
    !isListTitle(fromListTitle, HECHO_LIST_TITLE) &&
    isListTitle(toListTitle, HECHO_LIST_TITLE);
  const movedIntoApproved =
    !isListTitle(fromListTitle, APPROVED_LIST_TITLE) &&
    isListTitle(toListTitle, APPROVED_LIST_TITLE);

  const positions = new Map<number, number>([[input.cardId, input.toPosition]]);
  input.orderedCardIdsInTargetList.forEach((id, position) => {
    positions.set(id, position);
  });
  const positionCases = sql.join(
    [...positions].map(
      ([id, position]) => sql`when ${id} then ${position}::int`,
    ),
    sql` `,
  );
  await db
    .update(cards)
    .set({
      listId: input.toListId,
      position: sql`case ${cards.id} ${positionCases} end`,
    })
    .where(inArray(cards.id, [...positions.keys()]));

  if (fromListTitle !== toListTitle) {
    await recordCardActivity(db, {
      cardId: input.cardId,
      actorId: actor.id,
      action: "moved_list",
      details: { fromListTitle, toListTitle },
    });
  }

  const urls = {
    calendarUrl: getCalendarUrl(),
    boardsUrl: getBoardsUrl(),
  };

  await syncBoardCompletionState(db, input.boardId, {
    actorId: actor.id,
    urls,
  });

  const board = await db.query.boards.findFirst({
    where: eq(boards.id, input.boardId),
    columns: { competitionId: true, name: true },
    with: {
      competition: {
        columns: { id: true, city: true },
      },
    },
  });

  if (
    movedIntoHecho &&
    board?.competitionId &&
    board.competition &&
    (await isCompetitionOrganizer(db, board.competitionId, actor.id))
  ) {
    await notifyHechoReview({
      boardId: input.boardId,
      cardId: input.cardId,
      cardTitle: card.title,
      city: board.competition.city,
      competitionId: board.competitionId,
      actor: { id: actor.id, name: actor.name },
      urls,
    });
  }

  if (movedIntoApproved && board?.competitionId && actor.role === "delegate") {
    await maybeConfirmVenueFromApprovedCard({
      boardId: input.boardId,
      cardTitle: card.title,
      actorId: actor.id,
      urls,
    });
  }

  if (board?.competitionId) {
    await maybeNotifyReadinessSuggestion(input.boardId, actor.id, urls);
  }

  await touchBoardUpdatedAt(input.boardId);
  revalidatePath(`/boards/${input.boardId}`);
}

export async function updateCardAction(input: {
  boardId: number;
  cardId: number;
  title?: string;
  description?: string | null;
  dueDate?: string | null;
}) {
  const actor = await requireBoardAccess(input.boardId);
  await assertCardOnBoard(input.boardId, input.cardId);

  const changed: string[] = [];
  if (input.title !== undefined) changed.push("title");
  if (input.description !== undefined) changed.push("description");
  if (input.dueDate !== undefined) changed.push("dueDate");

  await db
    .update(cards)
    .set({
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined
        ? { description: input.description }
        : {}),
      ...(input.dueDate !== undefined
        ? {
            dueDate:
              input.dueDate === null || input.dueDate === ""
                ? null
                : new Date(`${input.dueDate}T12:00:00`),
          }
        : {}),
    })
    .where(eq(cards.id, input.cardId));

  if (changed.length > 0) {
    await recordCardActivity(db, {
      cardId: input.cardId,
      actorId: actor.id,
      action: "card_updated",
      details: { fields: changed },
    });
  }

  await touchBoardUpdatedAt(input.boardId);
  revalidatePath(`/boards/${input.boardId}`);
}

export async function toggleCardMemberAction(input: {
  boardId: number;
  cardId: number;
  userId: string;
  checked: boolean;
}) {
  const actor = await requireBoardAccess(input.boardId);
  await assertCardOnBoard(input.boardId, input.cardId);

  if (input.checked) {
    await assertUserAssignableToBoard(input.boardId, input.userId);
    let assignedCardTitle: string | undefined;
    let competitionName: string | null = null;
    let didAssign = false;

    await db.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(cardMembers)
        .values({ cardId: input.cardId, userId: input.userId })
        .onConflictDoNothing()
        .returning();

      if (!inserted) return;

      didAssign = true;
      const card = await tx.query.cards.findFirst({
        where: eq(cards.id, input.cardId),
        columns: { title: true },
      });
      const board = await tx.query.boards.findFirst({
        where: eq(boards.id, input.boardId),
        columns: { name: true },
        with: {
          competition: {
            columns: { name: true, city: true },
          },
        },
      });
      assignedCardTitle = card?.title;
      competitionName = resolveBoardCompetitionLabel(board);

      const assignee = await tx.query.user.findFirst({
        where: eq(user.id, input.userId),
        columns: { name: true },
      });
      await recordCardActivity(tx, {
        cardId: input.cardId,
        actorId: actor.id,
        action: "member_assigned",
        details: {
          userId: input.userId,
          userName: assignee?.name ?? null,
        },
      });

      await insertNotifications(tx, [
        {
          recipientId: input.userId,
          actorId: actor.id,
          type: "card_assigned",
          title: formatNotificationTitle("card_assigned", {
            cardTitle: card?.title,
          }),
          href: hrefForNotification("card_assigned", {
            urls: {
              calendarUrl: getCalendarUrl(),
              boardsUrl: getBoardsUrl(),
            },
            recipientRole: "user",
            boardId: input.boardId,
            cardId: input.cardId,
          }),
          payload: {
            boardId: input.boardId,
            boardName: board?.name,
            cardId: input.cardId,
            cardTitle: card?.title,
            actorName: actor.name,
          },
        },
      ]);
    });

    if (didAssign && input.userId !== actor.id) {
      const assignee = await db.query.user.findFirst({
        where: eq(user.id, input.userId),
        columns: { email: true, name: true },
      });
      if (assignee?.email && assignee.name) {
        const cardTitle = assignedCardTitle?.trim() || "una tarjeta";
        const boardHref = `${getBoardsUrl().replace(/\/$/, "")}/boards/${input.boardId}?card=${input.cardId}`;
        const assignTitle = `Te asignaron a «${cardTitle}»`;
        const assignSubject = competitionName
          ? `${assignTitle} — ${competitionName}`
          : assignTitle;
        try {
          await sendBoardNotificationEmail({
            to: assignee.email,
            recipientName: assignee.name,
            subject: assignSubject,
            title: assignTitle,
            bodyHtml: `<p>${actor.name ?? "Alguien"} te asignó a esta tarjeta.</p>`,
            ctaLabel: "Ver tarjeta",
            ctaHref: boardHref,
            competitionName,
          });
        } catch (err) {
          log.error("boards.card_assignment_email_failed", { error: err });
        }
      }
    }
  } else {
    const removed = await db.query.user.findFirst({
      where: eq(user.id, input.userId),
      columns: { name: true },
    });
    await db
      .delete(cardMembers)
      .where(
        and(
          eq(cardMembers.cardId, input.cardId),
          eq(cardMembers.userId, input.userId),
        ),
      );
    await recordCardActivity(db, {
      cardId: input.cardId,
      actorId: actor.id,
      action: "member_unassigned",
      details: {
        userId: input.userId,
        userName: removed?.name ?? null,
      },
    });
  }

  await touchBoardUpdatedAt(input.boardId);
  revalidatePath(`/boards/${input.boardId}`);
}

export async function createCardAction(input: {
  boardId: number;
  listId: number;
  title: string;
}) {
  const validated = createCardSchema.parse(input);
  const actor = await requireBoardAccess(validated.boardId);
  await assertListOnBoard(validated.boardId, validated.listId);

  const existing = await db.query.cards.findMany({
    where: eq(cards.listId, validated.listId),
    columns: { position: true },
  });
  const nextPosition =
    existing.reduce((max, card) => Math.max(max, card.position), -1) + 1;

  const [created] = await db
    .insert(cards)
    .values({
      listId: validated.listId,
      title: validated.title,
      position: nextPosition,
    })
    .returning({ id: cards.id });

  if (created) {
    await recordCardActivity(db, {
      cardId: created.id,
      actorId: actor.id,
      action: "card_created",
      details: { title: validated.title },
    });
  }

  await touchBoardUpdatedAt(validated.boardId);
  revalidatePath(`/boards/${validated.boardId}`);
}

export async function createListAction(input: {
  boardId: number;
  title: string;
}) {
  await requireBoardAccess(input.boardId);

  const title = input.title.trim();
  if (!title) throw new Error("El título de la lista es obligatorio");

  const existing = await db.query.boardLists.findMany({
    where: eq(boardLists.boardId, input.boardId),
    columns: { position: true },
  });
  const nextPosition =
    existing.reduce((max, list) => Math.max(max, list.position), -1) + 1;

  await db.insert(boardLists).values({
    boardId: input.boardId,
    title,
    position: nextPosition,
  });

  await touchBoardUpdatedAt(input.boardId);
  revalidatePath(`/boards/${input.boardId}`);
}

export async function archiveCardAction(input: {
  boardId: number;
  cardId: number;
}) {
  const actor = await requireBoardAccess(input.boardId);
  const card = await assertCardOnBoard(input.boardId, input.cardId);

  const listTitle = card.list?.title ?? "";
  if (
    isListTitle(listTitle, RESOURCES_LIST_TITLE) &&
    actor.role !== "delegate"
  ) {
    throw new Error("Solo un delegado puede archivar tarjetas de Recursos");
  }
  if (isDelegateOnlyCard(card.title) && actor.role !== "delegate") {
    throw new Error(`Solo un delegado puede archivar ${card.title.trim()}`);
  }

  await db
    .update(cards)
    .set({ archivedAt: new Date() })
    .where(eq(cards.id, input.cardId));

  await recordCardActivity(db, {
    cardId: input.cardId,
    actorId: actor.id,
    action: "card_archived",
    details: { listTitle },
  });

  await syncBoardCompletionState(db, input.boardId);
  await touchBoardUpdatedAt(input.boardId);
  revalidatePath(`/boards/${input.boardId}`);
}

export async function unarchiveCardAction(input: {
  boardId: number;
  cardId: number;
}) {
  const actor = await requireBoardAccess(input.boardId);
  const card = await assertCardOnBoard(input.boardId, input.cardId);

  const listTitle = card.list?.title ?? "";
  if (
    isListTitle(listTitle, RESOURCES_LIST_TITLE) &&
    actor.role !== "delegate"
  ) {
    throw new Error("Solo un delegado puede desarchivar tarjetas de Recursos");
  }
  if (isDelegateOnlyCard(card.title) && actor.role !== "delegate") {
    throw new Error(`Solo un delegado puede desarchivar ${card.title.trim()}`);
  }

  await db
    .update(cards)
    .set({ archivedAt: null })
    .where(eq(cards.id, input.cardId));

  await recordCardActivity(db, {
    cardId: input.cardId,
    actorId: actor.id,
    action: "card_unarchived",
    details: { listTitle },
  });

  await syncBoardCompletionState(db, input.boardId);
  await touchBoardUpdatedAt(input.boardId);
  revalidatePath(`/boards/${input.boardId}`);
}

export async function deleteCardAction(input: {
  boardId: number;
  cardId: number;
}) {
  const actor = await requireBoardAccess(input.boardId);
  if (actor.role !== "delegate") {
    throw new Error("Solo un delegado puede eliminar tarjetas");
  }

  await assertCardOnBoard(input.boardId, input.cardId);

  await db.delete(cards).where(eq(cards.id, input.cardId));

  await touchBoardUpdatedAt(input.boardId);
  revalidatePath(`/boards/${input.boardId}`);
}

export async function deleteListAction(input: {
  boardId: number;
  listId: number;
}) {
  const actor = await requireBoardAccess(input.boardId);
  if (actor.role !== "delegate") {
    throw new Error("Solo un delegado puede eliminar listas");
  }

  await assertListOnBoard(input.boardId, input.listId);

  await db.delete(boardLists).where(eq(boardLists.id, input.listId));

  await touchBoardUpdatedAt(input.boardId);
  revalidatePath(`/boards/${input.boardId}`);
}

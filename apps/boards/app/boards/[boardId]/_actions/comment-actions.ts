"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@workspace/db";
import {
  parseMentions,
  resolveAllMentionedUsers,
  resolveMentionedUsers,
} from "@workspace/db/mentions";
import {
  boardTeamByRole,
  boardTeamUsers,
  formatNotificationTitle,
  hrefForNotification,
  insertNotifications,
} from "@workspace/db/notifications";
import { boards, cardComments, cardMembers, cards } from "@workspace/db/schema";
import { escapeHtml } from "@workspace/email";
import { log } from "@workspace/server/log";

import {
  resolveBoardCompetitionLabel,
  sendBoardNotificationEmail,
} from "@/lib/board-emails";
import { commentRecipients } from "@/lib/comment-recipients";
import { getBoardsUrl, getCalendarUrl } from "@/lib/urls";
import {
  addCardCommentSchema,
  editCardCommentSchema,
} from "@/app/_lib/validations";

import {
  assertCardOnBoard,
  assertCommentOnBoard,
  requireBoardAccess,
  touchBoardUpdatedAt,
} from "../_lib/board-access";

export async function addCardCommentAction(input: {
  boardId: number;
  cardId: number;
  body: string;
}) {
  const validated = addCardCommentSchema.parse(input);
  const user = await requireBoardAccess(validated.boardId);
  await assertCardOnBoard(validated.boardId, validated.cardId);
  const body = validated.body;

  const [team, roleGroups] = await Promise.all([
    boardTeamUsers(db, validated.boardId),
    boardTeamByRole(db, validated.boardId),
  ]);
  const parsedMentions = parseMentions(body);
  const mentioned = resolveAllMentionedUsers(parsedMentions, roleGroups);

  const resolvedUserMentions = resolveMentionedUsers(
    parsedMentions.userWcaIds,
    roleGroups.all,
  );
  if (parsedMentions.userWcaIds.length > resolvedUserMentions.length) {
    throw new Error("Una o más menciones no son válidas para este tablero");
  }

  const mentionedIds = new Set(mentioned.map((member) => member.userId));
  const mentionEmailRecipients: { email: string; name: string }[] = [];
  const commentEmailRecipients: { email: string; name: string }[] = [];
  let cardTitle = "una tarjeta";
  let competitionName: string | null = null;

  await db.transaction(async (tx) => {
    await tx.insert(cardComments).values({
      cardId: input.cardId,
      authorId: user.id,
      body,
    });

    const members = await tx.query.cardMembers.findMany({
      where: eq(cardMembers.cardId, input.cardId),
      columns: { userId: true },
    });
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
    cardTitle = card?.title?.trim() || "una tarjeta";
    competitionName = resolveBoardCompetitionLabel(board);
    const urls = {
      calendarUrl: getCalendarUrl(),
      boardsUrl: getBoardsUrl(),
    };
    const cardHref = hrefForNotification("card_mention", {
      urls,
      recipientRole: "user",
      boardId: input.boardId,
      cardId: input.cardId,
    });

    const mentionRows = mentioned.map((member) => {
      const profile = team.find((person) => person.id === member.userId);
      if (profile?.email && member.userId !== user.id) {
        mentionEmailRecipients.push({
          email: profile.email,
          name: profile.name,
        });
      }

      return {
        recipientId: member.userId,
        actorId: user.id,
        type: "card_mention" as const,
        title: formatNotificationTitle("card_mention", {
          cardTitle: card?.title,
          actorName: user.name,
        }),
        href: cardHref,
        payload: {
          boardId: input.boardId,
          boardName: board?.name,
          cardId: input.cardId,
          cardTitle: card?.title,
          actorName: user.name,
        },
      };
    });

    const commentRows = commentRecipients({
      team,
      cardMemberIds: members.map((member) => member.userId),
      mentionedIds,
      actorId: user.id,
    }).map((recipientId) => {
      const profile = team.find((person) => person.id === recipientId);
      if (profile?.email) {
        commentEmailRecipients.push({
          email: profile.email,
          name: profile.name,
        });
      }

      return {
        recipientId,
        actorId: user.id,
        type: "card_comment" as const,
        title: formatNotificationTitle("card_comment", {
          cardTitle: card?.title,
        }),
        href: hrefForNotification("card_comment", {
          urls,
          recipientRole: "user",
          boardId: input.boardId,
          cardId: input.cardId,
        }),
        payload: {
          boardId: input.boardId,
          boardName: board?.name,
          cardId: input.cardId,
          cardTitle: card?.title,
          actorName: user.name,
        },
      };
    });

    await insertNotifications(tx, [...mentionRows, ...commentRows]);
  });

  const boardHref = `${getBoardsUrl().replace(/\/$/, "")}/boards/${input.boardId}?card=${input.cardId}`;
  const authorName = user.name?.trim() || "Alguien";
  const bodyHtml = `<p><strong>${escapeHtml(authorName)}</strong> escribió:</p><p>${escapeHtml(body).replaceAll("\n", "<br/>")}</p>`;
  const competitionSuffix = competitionName ? ` — ${competitionName}` : "";
  const emails = [
    ...mentionEmailRecipients.map((recipient) => ({
      recipient,
      title: `${authorName} te mencionó en «${cardTitle}»`,
      subject: `${authorName} te mencionó en «${cardTitle}»${competitionSuffix}`,
    })),
    ...commentEmailRecipients.map((recipient) => ({
      recipient,
      title: `${authorName} comentó en «${cardTitle}»`,
      subject: `${authorName} comentó en «${cardTitle}»${competitionSuffix}`,
    })),
  ];

  for (const { recipient, title, subject } of emails) {
    try {
      await sendBoardNotificationEmail({
        to: recipient.email,
        recipientName: recipient.name,
        subject,
        title,
        bodyHtml,
        ctaLabel: "Ver comentario",
        ctaHref: boardHref,
        competitionName,
      });
    } catch (err) {
      log.error("boards.comment_email_failed", {
        boardId: input.boardId,
        cardId: input.cardId,
        error: err,
      });
    }
  }

  await touchBoardUpdatedAt(input.boardId);
  revalidatePath(`/boards/${input.boardId}`);
}

export async function deleteCardCommentAction(input: {
  boardId: number;
  commentId: number;
}) {
  const user = await requireBoardAccess(input.boardId);
  const comment = await assertCommentOnBoard(input.boardId, input.commentId);

  if (comment.authorId !== user.id && user.role !== "delegate") {
    throw new Error("No puedes eliminar este comentario");
  }

  await db.delete(cardComments).where(eq(cardComments.id, input.commentId));

  await touchBoardUpdatedAt(input.boardId);
  revalidatePath(`/boards/${input.boardId}`);
}

export async function editCardCommentAction(input: {
  boardId: number;
  commentId: number;
  body: string;
}) {
  const validated = editCardCommentSchema.parse(input);
  const user = await requireBoardAccess(validated.boardId);
  const comment = await assertCommentOnBoard(
    validated.boardId,
    validated.commentId,
  );

  if (comment.authorId !== user.id) {
    throw new Error("Solo puedes editar tus propios comentarios");
  }

  const body = validated.body;
  const [team, roleGroups] = await Promise.all([
    boardTeamUsers(db, validated.boardId),
    boardTeamByRole(db, validated.boardId),
  ]);
  const parsedMentions = parseMentions(body);
  const mentioned = resolveAllMentionedUsers(parsedMentions, roleGroups);
  const resolvedUserMentions = resolveMentionedUsers(
    parsedMentions.userWcaIds,
    roleGroups.all,
  );
  if (parsedMentions.userWcaIds.length > resolvedUserMentions.length) {
    throw new Error("Una o más menciones no son válidas para este tablero");
  }

  const previousMentions = new Set(
    resolveAllMentionedUsers(parseMentions(comment.body), roleGroups).map(
      (member) => member.userId,
    ),
  );
  const newlyMentioned = mentioned.filter(
    (member) =>
      !previousMentions.has(member.userId) && member.userId !== user.id,
  );

  await db
    .update(cardComments)
    .set({ body, editedAt: new Date() })
    .where(eq(cardComments.id, validated.commentId));

  if (newlyMentioned.length > 0) {
    const board = await db.query.boards.findFirst({
      where: eq(boards.id, validated.boardId),
      columns: { name: true },
      with: {
        competition: {
          columns: { name: true, city: true },
        },
      },
    });
    const card = await db.query.cards.findFirst({
      where: eq(cards.id, comment.cardId),
      columns: { title: true },
    });
    const cardTitle = card?.title?.trim() || "una tarjeta";
    const competitionName = resolveBoardCompetitionLabel(board);
    const authorName = user.name?.trim() || "Alguien";
    const urls = {
      calendarUrl: getCalendarUrl(),
      boardsUrl: getBoardsUrl(),
    };
    const cardHref = hrefForNotification("card_mention", {
      urls,
      recipientRole: "user",
      boardId: validated.boardId,
      cardId: comment.cardId,
    });

    await insertNotifications(
      db,
      newlyMentioned.map((member) => ({
        recipientId: member.userId,
        actorId: user.id,
        type: "card_mention" as const,
        title: formatNotificationTitle("card_mention", {
          cardTitle: card?.title,
          actorName: user.name,
        }),
        href: cardHref,
        payload: {
          boardId: validated.boardId,
          boardName: board?.name,
          cardId: comment.cardId,
          cardTitle: card?.title,
          actorName: user.name,
        },
      })),
    );

    const boardHref = `${getBoardsUrl().replace(/\/$/, "")}/boards/${validated.boardId}?card=${comment.cardId}`;
    const bodyHtml = `<p><strong>${escapeHtml(authorName)}</strong> escribió:</p><p>${escapeHtml(body).replaceAll("\n", "<br/>")}</p>`;
    const mentionTitle = `${authorName} te mencionó en «${cardTitle}»`;
    const mentionSubject = competitionName
      ? `${mentionTitle} — ${competitionName}`
      : mentionTitle;
    for (const member of newlyMentioned) {
      const profile = team.find((person) => person.id === member.userId);
      if (!profile?.email) continue;
      try {
        await sendBoardNotificationEmail({
          to: profile.email,
          recipientName: profile.name,
          subject: mentionSubject,
          title: mentionTitle,
          bodyHtml,
          ctaLabel: "Ver comentario",
          ctaHref: boardHref,
          competitionName,
        });
      } catch (err) {
        log.error("boards.comment_edit_email_failed", {
          boardId: validated.boardId,
          commentId: validated.commentId,
          error: err,
        });
      }
    }
  }

  await touchBoardUpdatedAt(validated.boardId);
  revalidatePath(`/boards/${validated.boardId}`);
}

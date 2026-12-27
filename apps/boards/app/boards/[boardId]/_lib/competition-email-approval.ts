import { and, eq, inArray } from "drizzle-orm";

import { db } from "@workspace/db";
import {
  competitionEmailKindLabel,
  createCompetitionEmailSendRequest,
  getPendingCompetitionEmailSendRequest,
  loadCompetitionEmailActor,
  markCompetitionEmailSendRequestReviewed,
  type CompetitionEmailActor,
} from "@workspace/db/competition-email-send-requests";
import {
  CHAMPIONSHIP_FINAL_EMAIL_CARD_TITLE,
  CHAMPIONSHIP_INFORMATIVE_EMAIL_CARD_TITLE,
} from "@workspace/db/data/ams-championship-template";
import {
  FINAL_EMAIL_CARD_TITLE,
  INFORMATIVE_EMAIL_CARD_TITLE,
} from "@workspace/db/data/ams-board-template";
import {
  competitionDelegatesOnly,
  formatNotificationTitle,
  insertNotifications,
  type NotificationUser,
} from "@workspace/db/notifications";
import {
  boardLists,
  cards,
  competitions,
  user,
} from "@workspace/db/schema";
import type {
  CompetitionEmailSendChannel,
  CompetitionEmailSendKind,
} from "@workspace/db/competition-email-sends";

import { getBoardsUrl, getCalendarUrl } from "@/lib/urls";

export type PendingCompetitionEmailRequestClient = {
  id: number;
  kind: CompetitionEmailSendKind;
  channel: CompetitionEmailSendChannel;
  subject: string;
  html: string;
  requestedByName: string | null;
  requestedAt: string;
};

const INFORMATIVE_TITLES = [
  INFORMATIVE_EMAIL_CARD_TITLE,
  CHAMPIONSHIP_INFORMATIVE_EMAIL_CARD_TITLE,
];
const FINAL_TITLES = [
  FINAL_EMAIL_CARD_TITLE,
  CHAMPIONSHIP_FINAL_EMAIL_CARD_TITLE,
];

export async function loadEmailActorForCompetition(input: {
  competitionId: number;
  userId: string;
  wcaId: string | null;
}): Promise<CompetitionEmailActor> {
  return loadCompetitionEmailActor(db, input);
}

export async function loadPendingEmailRequestClient(input: {
  competitionId: number;
  kind: CompetitionEmailSendKind;
}): Promise<PendingCompetitionEmailRequestClient | null> {
  const row = await getPendingCompetitionEmailSendRequest(db, input);
  if (!row) return null;
  return {
    id: row.id,
    kind: row.kind,
    channel: row.channel,
    subject: row.subject,
    html: row.html,
    requestedByName: row.requestedByName,
    requestedAt: row.requestedAt.toISOString(),
  };
}

async function competitionNotifyContext(competitionId: number) {
  const competition = await db.query.competitions.findFirst({
    where: eq(competitions.id, competitionId),
    columns: { id: true, city: true, boardId: true, name: true },
  });
  return competition ?? null;
}

async function acceptedDelegateUsers(
  competitionId: number,
): Promise<NotificationUser[]> {
  return competitionDelegatesOnly(db, competitionId);
}

async function findEmailCard(input: {
  competitionId: number;
  kind: CompetitionEmailSendKind;
}) {
  const competition = await competitionNotifyContext(input.competitionId);
  if (!competition?.boardId) return null;
  const titles =
    input.kind === "final" ? FINAL_TITLES : INFORMATIVE_TITLES;
  const [row] = await db
    .select({ cardId: cards.id, boardId: boardLists.boardId })
    .from(cards)
    .innerJoin(boardLists, eq(cards.listId, boardLists.id))
    .where(
      and(
        eq(boardLists.boardId, competition.boardId),
        inArray(cards.title, titles),
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function requestCompetitionEmailSend(input: {
  competitionId: number;
  kind: CompetitionEmailSendKind;
  channel: CompetitionEmailSendChannel;
  requestedByUserId: string;
  subject: string;
  html: string;
  replyTo?: string | null;
}) {
  const created = await createCompetitionEmailSendRequest(db, input);
  if (!created.ok) return created;

  const competition = await competitionNotifyContext(input.competitionId);
  if (!competition) {
    return { ok: true as const, id: created.id };
  }

  const delegates = await acceptedDelegateUsers(input.competitionId);
  const card =
    input.kind === "custom"
      ? null
      : await findEmailCard({
          competitionId: input.competitionId,
          kind: input.kind,
        });
  const boardsUrl = getBoardsUrl().replace(/\/$/, "");
  const calendarUrl = getCalendarUrl().replace(/\/$/, "");
  const href =
    input.kind === "custom"
      ? `${calendarUrl}/panel/competencias/${input.competitionId}/correos/personalizado`
      : card
        ? `${boardsUrl}/boards/${card.boardId}?card=${card.cardId}`
        : `${calendarUrl}/panel/competencias/${input.competitionId}`;

  await insertNotifications(
    db,
    delegates.map((delegate) => ({
      recipientId: delegate.id,
      actorId: input.requestedByUserId,
      type: "competition_email_send_requested" as const,
      title: formatNotificationTitle("competition_email_send_requested", {
        city: competition.city,
      }),
      href,
      payload: {
        competitionId: input.competitionId,
        city: competition.city,
        requestId: created.id,
        emailKind: input.kind,
        boardId: card?.boardId,
        cardId: card?.cardId,
      },
    })),
  );

  return { ok: true as const, id: created.id };
}

export async function reviewCompetitionEmailSendRequest(input: {
  requestId: number;
  competitionId: number;
  status: "approved" | "rejected";
  reviewedByUserId: string;
}) {
  const reviewed = await markCompetitionEmailSendRequestReviewed(db, input);
  if (!reviewed) {
    return {
      ok: false as const,
      message: "Esa solicitud ya no está pendiente.",
    };
  }

  await notifyRequesterOfEmailReview({
    competitionId: input.competitionId,
    reviewedByUserId: input.reviewedByUserId,
    status: input.status,
    request: reviewed,
  });

  return { ok: true as const, request: reviewed };
}

export async function notifyRequesterOfEmailReview(input: {
  competitionId: number;
  reviewedByUserId: string;
  status: "approved" | "rejected";
  request: {
    id: number;
    kind: CompetitionEmailSendKind;
    requestedByUserId: string | null;
  };
}) {
  if (!input.request.requestedByUserId) return;
  const competition = await competitionNotifyContext(input.competitionId);
  const requester = await db.query.user.findFirst({
    where: eq(user.id, input.request.requestedByUserId),
    columns: { id: true },
  });
  if (!competition || !requester) return;
  const type =
    input.status === "approved"
      ? ("competition_email_send_approved" as const)
      : ("competition_email_send_rejected" as const);
  await insertNotifications(db, [
    {
      recipientId: requester.id,
      actorId: input.reviewedByUserId,
      type,
      title: formatNotificationTitle(type, { city: competition.city }),
      href: `${getCalendarUrl().replace(/\/$/, "")}/mis-competencias/correos`,
      payload: {
        competitionId: input.competitionId,
        city: competition.city,
        requestId: input.request.id,
        emailKind: input.request.kind,
      },
    },
  ]);
}

export function pendingRequestBlocksSendMessage() {
  return "Ya hay una solicitud de envío pendiente. Espera a que un delegado la revise.";
}

export { competitionEmailKindLabel };

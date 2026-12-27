import { and, eq } from "drizzle-orm";

import { db } from "@workspace/db";
import {
  competitionEmailSendStatusFromBatch,
  getCompetitionEmailSend,
  listCompetitionEmailSends,
  recipientsAfterBatchSend,
  recordCompetitionEmailSend,
  type CompetitionEmailSendDetail,
  type CompetitionEmailSendListItem,
} from "@workspace/db/competition-email-sends";
import {
  competitionDelegates,
  competitions,
  user,
} from "@workspace/db/schema";
import { log } from "@workspace/server/log";
import { fetchWcaCompetition } from "@workspace/social";

import { getWcaAccessTokenForUser } from "@/lib/wca-access-token";
import {
  competitorRecipientsFromWcif,
  fetchAuthenticatedWcif,
  wcaCompetitionIdFromUrl,
  type AuthenticatedWcif,
} from "@/lib/wca-authenticated-wcif";

export type CompetitionTeamFooterPerson = {
  name: string;
  image: string | null;
  role: "organizador" | "delegado";
};

export function teamFooterPeopleFromCompetition(competition: {
  delegates: {
    isPrimary?: boolean;
    delegate: {
      id: string;
      name: string;
      image: string | null;
    } | null;
  }[];
  organizers: {
    organizer: {
      id: string;
      name: string;
      image: string | null;
    } | null;
  }[];
}): CompetitionTeamFooterPerson[] {
  const people: CompetitionTeamFooterPerson[] = [];
  const seen = new Set<string>();
  const delegateIds = new Set(
    competition.delegates.flatMap((row) =>
      row.delegate ? [row.delegate.id] : [],
    ),
  );

  for (const row of competition.organizers) {
    const organizer = row.organizer;
    if (!organizer?.name.trim()) continue;
    if (delegateIds.has(organizer.id)) continue;
    if (seen.has(organizer.id)) continue;
    seen.add(organizer.id);
    people.push({
      name: organizer.name.trim(),
      image: organizer.image,
      role: "organizador",
    });
  }

  const delegates = [...competition.delegates].sort(
    (a, b) => Number(b.isPrimary) - Number(a.isPrimary),
  );
  for (const row of delegates) {
    const delegate = row.delegate;
    if (!delegate?.name.trim()) continue;
    if (seen.has(delegate.id)) continue;
    seen.add(delegate.id);
    people.push({
      name: delegate.name.trim(),
      image: delegate.image,
      role: "delegado",
    });
  }

  return people;
}

async function acceptedDelegateUserIds(competitionId: number) {
  const rows = await db
    .select({ id: user.id })
    .from(competitionDelegates)
    .innerJoin(user, eq(user.wcaId, competitionDelegates.delegateWcaId))
    .where(
      and(
        eq(competitionDelegates.competitionId, competitionId),
        eq(competitionDelegates.status, "accepted"),
      ),
    );
  return rows.map((row) => row.id);
}

async function fetchWcifWithToken(wcaId: string, userId: string) {
  const token = await getWcaAccessTokenForUser(userId);
  if (!token.ok) return { ok: false as const, message: token.message };
  const wcif = await fetchAuthenticatedWcif(wcaId, token.accessToken);
  if (!wcif.ok) return { ok: false as const, message: wcif.message };
  return { ok: true as const, wcif: wcif.wcif };
}

export async function loadAuthenticatedWcifForCompetition(input: {
  userId: string;
  competitionId?: number;
  wcaCompetitionUrl: string | null;
}): Promise<
  | { ok: true; wcif: AuthenticatedWcif; wcaId: string }
  | { ok: false; message: string }
> {
  const wcaId = wcaCompetitionIdFromUrl(input.wcaCompetitionUrl);
  if (!wcaId) {
    return {
      ok: false,
      message:
        "Guarda la URL de la WCA en la competencia antes de continuar.",
    };
  }

  const actorAttempt = await fetchWcifWithToken(wcaId, input.userId);
  if (actorAttempt.ok) {
    return { ok: true, wcif: actorAttempt.wcif, wcaId };
  }

  if (input.competitionId) {
    const delegateIds = await acceptedDelegateUserIds(input.competitionId);
    for (const delegateId of delegateIds) {
      if (delegateId === input.userId) continue;
      const fallback = await fetchWcifWithToken(wcaId, delegateId);
      if (fallback.ok) {
        return { ok: true, wcif: fallback.wcif, wcaId };
      }
    }
  }

  return { ok: false, message: actorAttempt.message };
}

export async function loadRecipientsForCompetition(input: {
  userId: string;
  competitionId?: number;
  wcaCompetitionUrl: string | null;
}) {
  const loaded = await loadAuthenticatedWcifForCompetition(input);
  if (!loaded.ok) return loaded;

  const recipients = competitorRecipientsFromWcif(loaded.wcif.persons);
  return { ok: true as const, recipients, wcaId: loaded.wcaId };
}

export async function loadCompetitionLogoUrl(
  wcaCompetitionUrl: string | null | undefined,
): Promise<string | null> {
  if (!wcaCompetitionUrl?.trim()) return null;
  const wca = await fetchWcaCompetition(wcaCompetitionUrl);
  if (!wca.ok) return null;
  return wca.competition.logoUrl?.trim() || null;
}

export async function loadCompetitionForCustomEmail(competitionId: number) {
  return db.query.competitions.findFirst({
    where: eq(competitions.id, competitionId),
    columns: {
      id: true,
      name: true,
      city: true,
      startDate: true,
      endDate: true,
      boardId: true,
      wcaCompetitionUrl: true,
      customEmailSubject: true,
      customEmailBody: true,
      customEmailSentAt: true,
      customEmailSentByUserId: true,
      customEmailRecipientCount: true,
    },
    with: {
      state: { columns: { name: true } },
      delegates: {
        with: {
          delegate: {
            columns: { id: true, name: true, image: true, wcaId: true },
          },
        },
      },
      organizers: {
        with: {
          organizer: {
            columns: { id: true, name: true, image: true, wcaId: true },
          },
        },
      },
    },
  });
}

export type CompetitionEmailSendListItemClient = Omit<
  CompetitionEmailSendListItem,
  "sentAt"
> & { sentAt: string };

export type CompetitionEmailSendDetailClient = Omit<
  CompetitionEmailSendDetail,
  "sentAt"
> & { sentAt: string };

function serializeSendListItem(
  row: CompetitionEmailSendListItem,
): CompetitionEmailSendListItemClient {
  return { ...row, sentAt: row.sentAt.toISOString() };
}

function serializeSendDetail(
  row: CompetitionEmailSendDetail,
): CompetitionEmailSendDetailClient {
  return { ...row, sentAt: row.sentAt.toISOString() };
}

export async function persistCompetitionEmailSend(input: {
  competitionId: number;
  channel: "resend" | "manual";
  status: "sent" | "partial" | "simulated";
  subject: string;
  html: string;
  replyTo?: string | null;
  sentByUserId: string;
  recipients: { name: string; email: string; status?: "sent" | "failed" }[];
}) {
  try {
    await recordCompetitionEmailSend(db, { ...input, kind: "custom" });
  } catch (error) {
    log.error("calendar.competition_email_send_history_failed", {
      error,
      competitionId: input.competitionId,
      channel: input.channel,
    });
  }
}

export async function persistCompetitionEmailBatchSend(input: {
  competitionId: number;
  subject: string;
  html: string;
  replyTo?: string | null;
  sentByUserId: string;
  recipients: { name: string; email: string }[];
  result: { ok: boolean; sent: number; reason?: string };
}) {
  const status = competitionEmailSendStatusFromBatch({
    ok: input.result.ok,
    sent: input.result.sent,
    simulated: input.result.reason === "simulated",
  });
  if (!status) return;

  await persistCompetitionEmailSend({
    competitionId: input.competitionId,
    channel: "resend",
    status,
    subject: input.subject,
    html: input.html,
    replyTo: input.replyTo,
    sentByUserId: input.sentByUserId,
    recipients: recipientsAfterBatchSend(
      input.recipients,
      input.result.ok ? input.recipients.length : input.result.sent,
    ),
  });
}

export async function loadCompetitionEmailSendHistory(input: {
  competitionId: number;
}): Promise<CompetitionEmailSendListItemClient[]> {
  const rows = await listCompetitionEmailSends(db, {
    competitionId: input.competitionId,
    kind: "custom",
  });
  return rows.map(serializeSendListItem);
}

export async function loadCompetitionEmailSendDetail(input: {
  competitionId: number;
  sendId: number;
}): Promise<CompetitionEmailSendDetailClient | null> {
  const row = await getCompetitionEmailSend(db, input);
  if (!row || row.kind !== "custom") return null;
  return serializeSendDetail(row);
}

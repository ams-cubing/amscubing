import { and, asc, desc, eq } from "drizzle-orm";

import type { db } from "./index";
import {
  competitionEmailSendRecipients,
  competitionEmailSends,
  user,
  type CompetitionEmailSendChannel,
  type CompetitionEmailSendKind,
  type CompetitionEmailSendRecipientStatus,
  type CompetitionEmailSendStatus,
} from "./schema";

export type {
  CompetitionEmailSendChannel,
  CompetitionEmailSendKind,
  CompetitionEmailSendRecipientStatus,
  CompetitionEmailSendStatus,
};

type DbOrTx = Pick<
  typeof db,
  "select" | "insert" | "update" | "delete" | "query" | "transaction"
>;

export const COMPETITION_EMAIL_SEND_LIST_COLUMNS = {
  id: competitionEmailSends.id,
  competitionId: competitionEmailSends.competitionId,
  kind: competitionEmailSends.kind,
  channel: competitionEmailSends.channel,
  status: competitionEmailSends.status,
  subject: competitionEmailSends.subject,
  replyTo: competitionEmailSends.replyTo,
  sentByUserId: competitionEmailSends.sentByUserId,
  sentAt: competitionEmailSends.sentAt,
  recipientCount: competitionEmailSends.recipientCount,
  attemptedCount: competitionEmailSends.attemptedCount,
} as const;

export type CompetitionEmailRecipientInput = {
  name: string;
  email: string;
  status?: CompetitionEmailSendRecipientStatus;
};

export type RecordCompetitionEmailSendInput = {
  competitionId: number;
  kind: CompetitionEmailSendKind;
  channel: CompetitionEmailSendChannel;
  status: CompetitionEmailSendStatus;
  subject: string;
  html: string;
  replyTo?: string | null;
  sentByUserId?: string | null;
  sentAt?: Date;
  recipients: CompetitionEmailRecipientInput[];
};

export type CompetitionEmailSendListItem = {
  id: number;
  competitionId: number;
  kind: CompetitionEmailSendKind;
  channel: CompetitionEmailSendChannel;
  status: CompetitionEmailSendStatus;
  subject: string;
  replyTo: string | null;
  sentByUserId: string | null;
  sentByName: string | null;
  sentAt: Date;
  recipientCount: number;
  attemptedCount: number;
};

export type CompetitionEmailSendDetail = CompetitionEmailSendListItem & {
  html: string;
  recipients: {
    name: string;
    email: string;
    status: CompetitionEmailSendRecipientStatus;
  }[];
};

/** Marks the first `sentCount` recipients as delivered and the rest as failed. */
export function recipientsAfterBatchSend(
  recipients: { name: string; email: string }[],
  sentCount: number,
): CompetitionEmailRecipientInput[] {
  const delivered = Math.max(0, Math.min(sentCount, recipients.length));
  return recipients.map((recipient, index) => ({
    name: recipient.name,
    email: recipient.email,
    status: index < delivered ? "sent" : "failed",
  }));
}

export function competitionEmailSendStatusFromBatch(input: {
  ok: boolean;
  sent: number;
  simulated?: boolean;
}): CompetitionEmailSendStatus | null {
  if (input.simulated) return "simulated";
  if (input.ok) return "sent";
  if (input.sent > 0) return "partial";
  return null;
}

export async function recordCompetitionEmailSend(
  dbOrTx: DbOrTx,
  input: RecordCompetitionEmailSendInput,
): Promise<number> {
  const recipients = input.recipients.map((recipient) => ({
    name: recipient.name.trim() || "Competidor",
    email: recipient.email.trim().toLowerCase(),
    status: recipient.status ?? ("sent" as const),
  }));
  const sentCount = recipients.filter((row) => row.status === "sent").length;
  const sentAt = input.sentAt ?? new Date();

  return dbOrTx.transaction(async (tx) => {
    const [row] = await tx
      .insert(competitionEmailSends)
      .values({
        competitionId: input.competitionId,
        kind: input.kind,
        channel: input.channel,
        status: input.status,
        subject: input.subject,
        html: input.html,
        replyTo: input.replyTo?.trim() || null,
        sentByUserId: input.sentByUserId ?? null,
        sentAt,
        recipientCount: sentCount,
        attemptedCount: recipients.length,
      })
      .returning({ id: competitionEmailSends.id });

    if (!row) {
      throw new Error("No se pudo guardar el historial del correo");
    }

    if (recipients.length > 0) {
      await tx.insert(competitionEmailSendRecipients).values(
        recipients.map((recipient) => ({
          sendId: row.id,
          name: recipient.name,
          email: recipient.email,
          status: recipient.status,
        })),
      );
    }

    return row.id;
  });
}

export async function listCompetitionEmailSends(
  dbOrTx: DbOrTx,
  options: {
    competitionId: number;
    kind: CompetitionEmailSendKind;
    limit?: number;
  },
): Promise<CompetitionEmailSendListItem[]> {
  const limit = Math.min(Math.max(options.limit ?? 50, 1), 200);
  const rows = await dbOrTx
    .select({
      ...COMPETITION_EMAIL_SEND_LIST_COLUMNS,
      sentByName: user.name,
    })
    .from(competitionEmailSends)
    .leftJoin(user, eq(competitionEmailSends.sentByUserId, user.id))
    .where(
      and(
        eq(competitionEmailSends.competitionId, options.competitionId),
        eq(competitionEmailSends.kind, options.kind),
      ),
    )
    .orderBy(
      desc(competitionEmailSends.sentAt),
      desc(competitionEmailSends.id),
    )
    .limit(limit);

  return rows.map((row) => ({
    ...row,
    sentByName: row.sentByName ?? null,
  }));
}

export async function getCompetitionEmailSend(
  dbOrTx: DbOrTx,
  options: { competitionId: number; sendId: number },
): Promise<CompetitionEmailSendDetail | null> {
  const [row] = await dbOrTx
    .select({
      ...COMPETITION_EMAIL_SEND_LIST_COLUMNS,
      html: competitionEmailSends.html,
      sentByName: user.name,
    })
    .from(competitionEmailSends)
    .leftJoin(user, eq(competitionEmailSends.sentByUserId, user.id))
    .where(
      and(
        eq(competitionEmailSends.id, options.sendId),
        eq(competitionEmailSends.competitionId, options.competitionId),
      ),
    )
    .limit(1);

  if (!row) return null;

  const recipients = await dbOrTx
    .select({
      name: competitionEmailSendRecipients.name,
      email: competitionEmailSendRecipients.email,
      status: competitionEmailSendRecipients.status,
    })
    .from(competitionEmailSendRecipients)
    .where(eq(competitionEmailSendRecipients.sendId, row.id))
    .orderBy(
      asc(competitionEmailSendRecipients.name),
      asc(competitionEmailSendRecipients.email),
    );

  return {
    ...row,
    sentByName: row.sentByName ?? null,
    recipients,
  };
}

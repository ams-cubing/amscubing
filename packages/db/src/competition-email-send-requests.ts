import { and, desc, eq, inArray } from "drizzle-orm";

import type { db } from "./index";
import {
  competitionDelegates,
  competitionEmailSendRequests,
  competitionOrganizers,
  competitions,
  user,
  type CompetitionEmailSendChannel,
  type CompetitionEmailSendKind,
  type CompetitionEmailSendRequestStatus,
} from "./schema";

export type {
  CompetitionEmailSendChannel,
  CompetitionEmailSendKind,
  CompetitionEmailSendRequestStatus,
};

type DbOrTx = Pick<
  typeof db,
  "select" | "insert" | "update" | "delete" | "query" | "transaction"
>;

export type CompetitionEmailActor = {
  isDelegate: boolean;
  isOrganizer: boolean;
  emailSendWithoutApproval: boolean;
  canAccess: boolean;
  canSendNow: boolean;
  canRequestSend: boolean;
};

export const COMPETITION_EMAIL_SEND_REQUEST_LIST_COLUMNS = {
  id: competitionEmailSendRequests.id,
  competitionId: competitionEmailSendRequests.competitionId,
  kind: competitionEmailSendRequests.kind,
  channel: competitionEmailSendRequests.channel,
  status: competitionEmailSendRequests.status,
  requestedByUserId: competitionEmailSendRequests.requestedByUserId,
  reviewedByUserId: competitionEmailSendRequests.reviewedByUserId,
  requestedAt: competitionEmailSendRequests.requestedAt,
  reviewedAt: competitionEmailSendRequests.reviewedAt,
  subject: competitionEmailSendRequests.subject,
  replyTo: competitionEmailSendRequests.replyTo,
} as const;

export type CompetitionEmailSendRequestListItem = {
  id: number;
  competitionId: number;
  kind: CompetitionEmailSendKind;
  channel: CompetitionEmailSendChannel;
  status: CompetitionEmailSendRequestStatus;
  requestedByUserId: string | null;
  requestedByName: string | null;
  reviewedByUserId: string | null;
  requestedAt: Date;
  reviewedAt: Date | null;
  subject: string;
  replyTo: string | null;
  competitionName: string | null;
  competitionCity: string;
};

export type CreateCompetitionEmailSendRequestInput = {
  competitionId: number;
  kind: CompetitionEmailSendKind;
  channel: CompetitionEmailSendChannel;
  requestedByUserId: string;
  subject: string;
  html: string;
  replyTo?: string | null;
};

export async function loadCompetitionEmailActor(
  dbx: DbOrTx,
  input: { competitionId: number; userId: string; wcaId: string | null },
): Promise<CompetitionEmailActor> {
  const [organizer, delegate] = await Promise.all([
    dbx.query.competitionOrganizers.findFirst({
      where: and(
        eq(competitionOrganizers.competitionId, input.competitionId),
        eq(competitionOrganizers.organizerUserId, input.userId),
      ),
      columns: { emailSendWithoutApproval: true },
    }),
    input.wcaId
      ? dbx.query.competitionDelegates.findFirst({
          where: and(
            eq(competitionDelegates.competitionId, input.competitionId),
            eq(competitionDelegates.delegateWcaId, input.wcaId),
            eq(competitionDelegates.status, "accepted"),
          ),
          columns: { delegateWcaId: true },
        })
      : Promise.resolve(undefined),
  ]);

  const isDelegate = Boolean(delegate);
  const isOrganizer = Boolean(organizer);
  const emailSendWithoutApproval = Boolean(
    organizer?.emailSendWithoutApproval,
  );
  const canAccess = isDelegate || isOrganizer;
  const canSendNow = isDelegate || (isOrganizer && emailSendWithoutApproval);

  return {
    isDelegate,
    isOrganizer,
    emailSendWithoutApproval,
    canAccess,
    canSendNow,
    canRequestSend: isOrganizer && !canSendNow,
  };
}

export async function setOrganizerEmailSendWithoutApproval(
  dbx: DbOrTx,
  input: {
    competitionId: number;
    organizerUserId: string;
    allowed: boolean;
  },
) {
  const updated = await dbx
    .update(competitionOrganizers)
    .set({ emailSendWithoutApproval: input.allowed })
    .where(
      and(
        eq(competitionOrganizers.competitionId, input.competitionId),
        eq(competitionOrganizers.organizerUserId, input.organizerUserId),
      ),
    )
    .returning({ organizerUserId: competitionOrganizers.organizerUserId });

  return updated[0] ?? null;
}

export async function getPendingCompetitionEmailSendRequest(
  dbx: DbOrTx,
  input: { competitionId: number; kind: CompetitionEmailSendKind },
) {
  const [row] = await dbx
    .select({
      ...COMPETITION_EMAIL_SEND_REQUEST_LIST_COLUMNS,
      html: competitionEmailSendRequests.html,
      requestedByName: user.name,
    })
    .from(competitionEmailSendRequests)
    .leftJoin(
      user,
      eq(user.id, competitionEmailSendRequests.requestedByUserId),
    )
    .where(
      and(
        eq(competitionEmailSendRequests.competitionId, input.competitionId),
        eq(competitionEmailSendRequests.kind, input.kind),
        eq(competitionEmailSendRequests.status, "pending"),
      ),
    )
    .limit(1);

  return row ?? null;
}

export async function createCompetitionEmailSendRequest(
  dbx: DbOrTx,
  input: CreateCompetitionEmailSendRequestInput,
) {
  const pending = await getPendingCompetitionEmailSendRequest(dbx, {
    competitionId: input.competitionId,
    kind: input.kind,
  });
  if (pending) {
    return {
      ok: false as const,
      message:
        "Ya hay una solicitud de envío pendiente. Espera a que un delegado la revise.",
    };
  }

  try {
    const [row] = await dbx
      .insert(competitionEmailSendRequests)
      .values({
        competitionId: input.competitionId,
        kind: input.kind,
        channel: input.channel,
        status: "pending",
        requestedByUserId: input.requestedByUserId,
        subject: input.subject,
        html: input.html,
        replyTo: input.replyTo ?? null,
      })
      .returning({ id: competitionEmailSendRequests.id });

    if (!row) {
      return {
        ok: false as const,
        message: "No se pudo registrar la solicitud de envío.",
      };
    }
    return { ok: true as const, id: row.id };
  } catch (error) {
    const pendingAgain = await getPendingCompetitionEmailSendRequest(dbx, {
      competitionId: input.competitionId,
      kind: input.kind,
    });
    if (pendingAgain) {
      return {
        ok: false as const,
        message:
          "Ya hay una solicitud de envío pendiente. Espera a que un delegado la revise.",
      };
    }
    throw error;
  }
}

export async function markCompetitionEmailSendRequestReviewed(
  dbx: DbOrTx,
  input: {
    requestId: number;
    competitionId: number;
    status: Extract<CompetitionEmailSendRequestStatus, "approved" | "rejected">;
    reviewedByUserId: string;
  },
) {
  const [row] = await dbx
    .update(competitionEmailSendRequests)
    .set({
      status: input.status,
      reviewedByUserId: input.reviewedByUserId,
      reviewedAt: new Date(),
    })
    .where(
      and(
        eq(competitionEmailSendRequests.id, input.requestId),
        eq(competitionEmailSendRequests.competitionId, input.competitionId),
        eq(competitionEmailSendRequests.status, "pending"),
      ),
    )
    .returning({
      id: competitionEmailSendRequests.id,
      kind: competitionEmailSendRequests.kind,
      channel: competitionEmailSendRequests.channel,
      requestedByUserId: competitionEmailSendRequests.requestedByUserId,
      subject: competitionEmailSendRequests.subject,
      html: competitionEmailSendRequests.html,
      replyTo: competitionEmailSendRequests.replyTo,
    });

  return row ?? null;
}

export async function listPendingCompetitionEmailSendRequestsForUser(
  dbx: DbOrTx,
  input: { userId: string; competitionIds?: number[] },
): Promise<CompetitionEmailSendRequestListItem[]> {
  const organizerRows = await dbx
    .select({ competitionId: competitionOrganizers.competitionId })
    .from(competitionOrganizers)
    .where(eq(competitionOrganizers.organizerUserId, input.userId));

  const competitionIds =
    input.competitionIds ?? organizerRows.map((row) => row.competitionId);
  if (competitionIds.length === 0) return [];

  return dbx
    .select({
      id: competitionEmailSendRequests.id,
      competitionId: competitionEmailSendRequests.competitionId,
      kind: competitionEmailSendRequests.kind,
      channel: competitionEmailSendRequests.channel,
      status: competitionEmailSendRequests.status,
      requestedByUserId: competitionEmailSendRequests.requestedByUserId,
      requestedByName: user.name,
      reviewedByUserId: competitionEmailSendRequests.reviewedByUserId,
      requestedAt: competitionEmailSendRequests.requestedAt,
      reviewedAt: competitionEmailSendRequests.reviewedAt,
      subject: competitionEmailSendRequests.subject,
      replyTo: competitionEmailSendRequests.replyTo,
      competitionName: competitions.name,
      competitionCity: competitions.city,
    })
    .from(competitionEmailSendRequests)
    .innerJoin(
      competitions,
      eq(competitions.id, competitionEmailSendRequests.competitionId),
    )
    .leftJoin(
      user,
      eq(user.id, competitionEmailSendRequests.requestedByUserId),
    )
    .where(
      and(
        inArray(competitionEmailSendRequests.competitionId, competitionIds),
        eq(competitionEmailSendRequests.status, "pending"),
      ),
    )
    .orderBy(desc(competitionEmailSendRequests.requestedAt));
}

export function competitionEmailKindLabel(kind: CompetitionEmailSendKind) {
  switch (kind) {
    case "informative":
      return "Correo informativo";
    case "final":
      return "Correo final";
    case "custom":
      return "Correo personalizado";
  }
}

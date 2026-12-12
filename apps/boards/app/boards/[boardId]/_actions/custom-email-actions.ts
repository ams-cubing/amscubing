"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { db } from "@workspace/db";
import { CUSTOM_EMAIL_CARD_TITLE } from "@workspace/db/data/ams-board-template";
import { consumeRateLimit } from "@workspace/db/rate-limit";
import { boards, competitions, user } from "@workspace/db/schema";
import {
  competitionTeamEmailFooterHtml,
  isDeliverableEmail,
  markdownEmailBodyToHtml,
  renderEmailLayout,
  sendEmails,
} from "@workspace/email";
import { log } from "@workspace/server/log";

import { canAccessBoard } from "@/lib/boards";
import { requireSessionOrUnauthorized } from "@/lib/session";

import {
  assertCardOnBoard,
  requireBoardAccess,
  resolveSessionUserId,
} from "../_lib/board-access";
import {
  BOARDS_TOOLS_DENIED_MESSAGE,
  boardsToolsBetaDenial,
  boardHasToolsBeta,
} from "../_lib/boards-tools-beta";
import {
  assertCompetitionDelegateOrOrganizer,
  loadCompetitionLogoUrl,
  loadRecipientsForCompetition,
  teamFooterPeopleFromCompetition,
} from "../_lib/competitor-email";

type ActionFail = { ok: false; message: string };
type ActionOk<T extends object = object> = {
  ok: true;
  message: string;
} & T;

async function assertCustomEmailCard(boardId: number, cardId: number) {
  const card = await assertCardOnBoard(boardId, cardId);
  if (card.title.trim() !== CUSTOM_EMAIL_CARD_TITLE) {
    throw new Error("Esta tarjeta no maneja el correo personalizado");
  }
  return card;
}

async function loadCompetitionForBoard(boardId: number) {
  const board = await db.query.boards.findFirst({
    where: eq(boards.id, boardId),
    columns: { competitionId: true },
  });
  if (!board?.competitionId) return null;

  return db.query.competitions.findFirst({
    where: eq(competitions.id, board.competitionId),
    columns: {
      id: true,
      name: true,
      city: true,
      startDate: true,
      endDate: true,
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

function defaultSubject(competitionName: string) {
  return `[AMS] ${competitionName}`;
}

function defaultBody(competitionName: string) {
  return `Hola,\n\nTe escribimos con un aviso sobre **${competitionName}**.\n\n`;
}

async function buildCustomEmailHtml(input: {
  competition: NonNullable<Awaited<ReturnType<typeof loadCompetitionForBoard>>>;
  subject: string;
  body: string;
}) {
  const competitionLogoUrl = await loadCompetitionLogoUrl(
    input.competition.wcaCompetitionUrl,
  );
  const teamFooter = competitionTeamEmailFooterHtml({
    people: teamFooterPeopleFromCompetition(input.competition),
    logoUrl: competitionLogoUrl,
    competitionName: input.competition.name,
  });
  return renderEmailLayout({
    previewText: input.subject,
    title: input.subject,
    bodyHtml: `${markdownEmailBodyToHtml(input.body)}${teamFooter}`,
  });
}

export type CustomEmailDraftData = {
  subject: string;
  body: string;
  sentAt: string | null;
  sentRecipientCount: number | null;
  canSend: boolean;
  wcaCompetitionUrl: string | null;
};

export async function loadCustomEmailCard(input: {
  boardId: number;
  cardId: number;
}): Promise<ActionFail | ActionOk<{ data: CustomEmailDraftData }>> {
  const session = await requireSessionOrUnauthorized();
  if (!(await canAccessBoard(session.user, input.boardId))) {
    return { ok: false, message: "No tienes acceso a este tablero" };
  }
  if (!(await boardHasToolsBeta(input.boardId))) {
    return { ok: false, message: BOARDS_TOOLS_DENIED_MESSAGE };
  }
  const userId = await resolveSessionUserId(session.user);
  await assertCustomEmailCard(input.boardId, input.cardId);

  const competition = await loadCompetitionForBoard(input.boardId);
  if (!competition) {
    return {
      ok: false,
      message: "Este tablero no está ligado a una competencia",
    };
  }

  const role = await assertCompetitionDelegateOrOrganizer({
    competitionId: competition.id,
    userId,
    wcaId: session.user.wcaId,
  });
  const competitionName =
    competition.name?.trim() || "la competencia";

  return {
    ok: true,
    message: "Borrador cargado",
    data: {
      subject:
        competition.customEmailSubject?.trim() ||
        defaultSubject(competitionName),
      body:
        competition.customEmailBody?.trim() || defaultBody(competitionName),
      sentAt: competition.customEmailSentAt?.toISOString() ?? null,
      sentRecipientCount: competition.customEmailRecipientCount,
      canSend: role.ok,
      wcaCompetitionUrl: competition.wcaCompetitionUrl,
    },
  };
}

const draftSchema = z.object({
  boardId: z.number().int().positive(),
  cardId: z.number().int().positive(),
  subject: z.string().trim().min(1).max(300),
  body: z.string().trim().min(1).max(20000),
});

export async function saveCustomEmailDraft(
  raw: z.input<typeof draftSchema>,
): Promise<ActionFail | ActionOk> {
  const parsed = draftSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, message: "Revisa el asunto y el cuerpo" };
  }
  const input = parsed.data;
  const actor = await requireBoardAccess(input.boardId);
  const betaDenied = await boardsToolsBetaDenial(input.boardId);
  if (betaDenied) {
    return { ok: false, message: betaDenied };
  }
  await assertCustomEmailCard(input.boardId, input.cardId);

  const competition = await loadCompetitionForBoard(input.boardId);
  if (!competition) {
    return {
      ok: false,
      message: "Este tablero no está ligado a una competencia",
    };
  }

  const role = await assertCompetitionDelegateOrOrganizer({
    competitionId: competition.id,
    userId: actor.id,
    wcaId: actor.wcaId,
  });
  if (!role.ok) return role;

  const { allowed } = await consumeRateLimit({
    key: `boards:custom-email-draft:user:${actor.id}`,
    windowMs: 10 * 60 * 1000,
    max: 60,
  });
  if (!allowed) {
    return {
      ok: false,
      message: "Espera unos minutos antes de volver a guardar el borrador",
    };
  }

  await db
    .update(competitions)
    .set({
      customEmailSubject: input.subject,
      customEmailBody: input.body,
      updatedAt: new Date(),
    })
    .where(eq(competitions.id, competition.id));

  revalidatePath(`/boards/${input.boardId}`);
  return { ok: true, message: "Borrador guardado" };
}

export async function previewCustomEmailRecipients(input: {
  boardId: number;
  cardId: number;
}): Promise<
  ActionFail | ActionOk<{ count: number; sampleNames: string[] }>
> {
  const actor = await requireBoardAccess(input.boardId);
  const betaDenied = await boardsToolsBetaDenial(input.boardId);
  if (betaDenied) {
    return { ok: false, message: betaDenied };
  }
  await assertCustomEmailCard(input.boardId, input.cardId);

  const competition = await loadCompetitionForBoard(input.boardId);
  if (!competition) {
    return {
      ok: false,
      message: "Este tablero no está ligado a una competencia",
    };
  }

  const role = await assertCompetitionDelegateOrOrganizer({
    competitionId: competition.id,
    userId: actor.id,
    wcaId: actor.wcaId,
  });
  if (!role.ok) return role;

  const { allowed } = await consumeRateLimit({
    key: `boards:custom-email-preview:user:${actor.id}`,
    windowMs: 10 * 60 * 1000,
    max: 30,
  });
  if (!allowed) {
    return {
      ok: false,
      message: "Espera unos minutos antes de volver a consultar destinatarios",
    };
  }

  const loaded = await loadRecipientsForCompetition({
    userId: actor.id,
    wcaCompetitionUrl: competition.wcaCompetitionUrl,
  });
  if (!loaded.ok) return loaded;

  return {
    ok: true,
    message: `Se encontraron ${loaded.recipients.length} destinatarios`,
    count: loaded.recipients.length,
    sampleNames: loaded.recipients.slice(0, 5).map((row) => row.name),
  };
}

export async function previewCustomEmailHtml(input: {
  boardId: number;
  cardId: number;
  subject: string;
  body: string;
}): Promise<ActionFail | ActionOk<{ html: string }>> {
  const actor = await requireBoardAccess(input.boardId);
  const betaDenied = await boardsToolsBetaDenial(input.boardId);
  if (betaDenied) {
    return { ok: false, message: betaDenied };
  }
  await assertCustomEmailCard(input.boardId, input.cardId);

  const competition = await loadCompetitionForBoard(input.boardId);
  if (!competition) {
    return {
      ok: false,
      message: "Este tablero no está ligado a una competencia",
    };
  }

  const role = await assertCompetitionDelegateOrOrganizer({
    competitionId: competition.id,
    userId: actor.id,
    wcaId: actor.wcaId,
  });
  if (!role.ok) return role;

  const subject = input.subject.trim();
  const body = input.body.trim();
  if (!subject || !body) {
    return { ok: false, message: "Revisa el asunto y el cuerpo" };
  }

  const html = await buildCustomEmailHtml({ competition, subject, body });
  return { ok: true, message: "Vista previa lista", html };
}

const sendSchema = z.object({
  boardId: z.number().int().positive(),
  cardId: z.number().int().positive(),
  subject: z.string().trim().min(1).max(300),
  body: z.string().trim().min(1).max(20000),
  confirmResend: z.boolean().optional(),
});

export async function sendCustomEmail(
  raw: z.input<typeof sendSchema>,
): Promise<ActionFail | ActionOk<{ recipientCount: number }>> {
  const parsed = sendSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, message: "Revisa el asunto y el cuerpo" };
  }
  const input = parsed.data;
  const actor = await requireBoardAccess(input.boardId);
  const betaDenied = await boardsToolsBetaDenial(input.boardId);
  if (betaDenied) {
    return { ok: false, message: betaDenied };
  }
  await assertCustomEmailCard(input.boardId, input.cardId);

  const competition = await loadCompetitionForBoard(input.boardId);
  if (!competition) {
    return {
      ok: false,
      message: "Este tablero no está ligado a una competencia",
    };
  }

  const role = await assertCompetitionDelegateOrOrganizer({
    competitionId: competition.id,
    userId: actor.id,
    wcaId: actor.wcaId,
  });
  if (!role.ok) return role;

  if (competition.customEmailSentAt && !input.confirmResend) {
    return {
      ok: false,
      message:
        "Este correo ya se envió. Confirma el reenvío si quieres mandarlo otra vez.",
    };
  }

  const [userLimit, competitionLimit] = await Promise.all([
    consumeRateLimit({
      key: `boards:custom-email:user:${actor.id}`,
      windowMs: 60 * 60 * 1000,
      max: 5,
    }),
    consumeRateLimit({
      key: `boards:custom-email:competition:${competition.id}`,
      windowMs: 24 * 60 * 60 * 1000,
      max: 5,
    }),
  ]);
  if (!userLimit.allowed || !competitionLimit.allowed) {
    return {
      ok: false,
      message: "Límite de envíos alcanzado. Inténtalo más tarde.",
    };
  }

  const loaded = await loadRecipientsForCompetition({
    userId: actor.id,
    wcaCompetitionUrl: competition.wcaCompetitionUrl,
  });
  if (!loaded.ok) return loaded;
  if (loaded.recipients.length === 0) {
    return {
      ok: false,
      message:
        "No hay competidores aceptados con correo en la WCA para esta competencia.",
    };
  }

  const sender = await db.query.user.findFirst({
    where: eq(user.id, actor.id),
    columns: { email: true, name: true },
  });
  const replyTo =
    sender && isDeliverableEmail(sender.email) ? sender.email : undefined;

  await db
    .update(competitions)
    .set({
      customEmailSubject: input.subject,
      customEmailBody: input.body,
      updatedAt: new Date(),
    })
    .where(eq(competitions.id, competition.id));

  const html = await buildCustomEmailHtml({
    competition,
    subject: input.subject,
    body: input.body,
  });
  const batch = loaded.recipients.map((recipient) => ({
    to: recipient.email,
    subject: input.subject,
    html,
    replyTo,
  }));

  const sent = await sendEmails(batch);
  if (!sent.ok) {
    log.error("boards.custom_email_send_failed", {
      competitionId: competition.id,
      userId: actor.id,
      attempted: loaded.recipients.length,
      sent: sent.sent,
    });
    return {
      ok: false,
      message:
        sent.sent > 0
          ? `El envío falló a mitad de camino (${sent.sent} enviados). Usa la descarga manual o revisa Resend.`
          : "No se pudo enviar el correo. Usa la descarga manual o verifica RESEND_API_KEY.",
    };
  }

  await db
    .update(competitions)
    .set({
      customEmailSentAt: new Date(),
      customEmailSentByUserId: actor.id,
      customEmailRecipientCount: sent.sent,
      updatedAt: new Date(),
    })
    .where(eq(competitions.id, competition.id));

  log.info("boards.custom_email_sent", {
    competitionId: competition.id,
    userId: actor.id,
    recipientCount: sent.sent,
    wcaId: loaded.wcaId,
  });

  revalidatePath(`/boards/${input.boardId}`);
  return {
    ok: true,
    message: `Correo enviado a ${sent.sent} competidores`,
    recipientCount: sent.sent,
  };
}

const markManualSchema = z.object({
  boardId: z.number().int().positive(),
  cardId: z.number().int().positive(),
  subject: z.string().trim().min(1).max(300),
  body: z.string().trim().min(1).max(20000),
  recipientCount: z.number().int().nonnegative().optional(),
  confirmResend: z.boolean().optional(),
});

export async function markCustomEmailSentManually(
  raw: z.input<typeof markManualSchema>,
): Promise<ActionFail | ActionOk<{ recipientCount: number }>> {
  const parsed = markManualSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, message: "Revisa el asunto y el cuerpo" };
  }
  const input = parsed.data;
  const actor = await requireBoardAccess(input.boardId);
  const betaDenied = await boardsToolsBetaDenial(input.boardId);
  if (betaDenied) {
    return { ok: false, message: betaDenied };
  }
  await assertCustomEmailCard(input.boardId, input.cardId);

  const competition = await loadCompetitionForBoard(input.boardId);
  if (!competition) {
    return {
      ok: false,
      message: "Este tablero no está ligado a una competencia",
    };
  }

  const role = await assertCompetitionDelegateOrOrganizer({
    competitionId: competition.id,
    userId: actor.id,
    wcaId: actor.wcaId,
  });
  if (!role.ok) return role;

  if (competition.customEmailSentAt && !input.confirmResend) {
    return {
      ok: false,
      message:
        "Este correo ya se marcó como enviado. Confirma si quieres actualizar el registro.",
    };
  }

  let recipientCount = input.recipientCount;
  if (recipientCount == null) {
    const loaded = await loadRecipientsForCompetition({
      userId: actor.id,
      wcaCompetitionUrl: competition.wcaCompetitionUrl,
    });
    if (!loaded.ok) return loaded;
    recipientCount = loaded.recipients.length;
  }

  await db
    .update(competitions)
    .set({
      customEmailSubject: input.subject,
      customEmailBody: input.body,
      customEmailSentAt: new Date(),
      customEmailSentByUserId: actor.id,
      customEmailRecipientCount: recipientCount,
      updatedAt: new Date(),
    })
    .where(eq(competitions.id, competition.id));

  log.info("boards.custom_email_marked_manual", {
    competitionId: competition.id,
    userId: actor.id,
    recipientCount,
  });

  revalidatePath(`/boards/${input.boardId}`);
  return {
    ok: true,
    message: `Marcado como enviado manualmente (${recipientCount} destinatarios)`,
    recipientCount,
  };
}

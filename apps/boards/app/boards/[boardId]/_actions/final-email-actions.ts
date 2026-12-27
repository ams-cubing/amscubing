"use server";

import { asc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { db } from "@workspace/db";
import { recordCardActivity } from "@workspace/db/card-activity";
import { FINAL_EMAIL_CARD_TITLE } from "@workspace/db/data/ams-board-template";
import { CHAMPIONSHIP_FINAL_EMAIL_CARD_TITLE } from "@workspace/db/data/ams-championship-template";
import { consumeRateLimit } from "@workspace/db/rate-limit";
import {
  boards,
  competitionSponsors,
  competitions,
  user,
} from "@workspace/db/schema";
import { getCompetitionBudgetSheet } from "@workspace/db/budget";
import {
  BUDGET_SUMMARY_PLACEHOLDER,
  competitionBudgetSummaryTableHtml,
  competitionIlrUrl,
  competitionTeamEmailFooterHtml,
  competitionThankYouMarkdownBody,
  competitionThankYouSubject,
  EMAIL_FROM_ADDRESS,
  EMAIL_FROM_NAME,
  isDeliverableEmail,
  markdownEmailBodyToHtml,
  renderEmailLayout,
  sendEmails,
  type BudgetSummaryEmailInput,
} from "@workspace/email";
import { log } from "@workspace/server/log";

import { canAccessBoard } from "@/lib/boards";
import { requireSessionOrUnauthorized } from "@/lib/session";
import { getWebUrl } from "@/lib/urls";
import { wcaCompetitionIdFromUrl } from "@/lib/wca-authenticated-wcif";

import { autoMoveCardToHecho } from "../_lib/auto-move-card";
import {
  assertCardOnBoard,
  requireBoardAccess,
  resolveSessionUserId,
  touchBoardUpdatedAt,
} from "../_lib/board-access";
import {
  BOARDS_TOOLS_DENIED_MESSAGE,
  boardsToolsBetaDenial,
  boardHasToolsBeta,
} from "../_lib/boards-tools-beta";
import {
  loadEmailActorForCompetition,
  loadPendingEmailRequestClient,
  pendingRequestBlocksSendMessage,
  requestCompetitionEmailSend,
  reviewCompetitionEmailSendRequest,
  type PendingCompetitionEmailRequestClient,
} from "../_lib/competition-email-approval";
import {
  assertCompetitionDelegateOrOrganizer,
  formatCompetitionDateLabel,
  loadCompetitionEmailSendDetail,
  loadCompetitionEmailSendHistory,
  loadCompetitionLogoUrl,
  loadCompetedRecipientsForCompetition,
  persistCompetitionEmailBatchSend,
  persistCompetitionEmailSend,
  placeLabel,
  teamFooterPeopleFromCompetition,
  type CompetitionEmailSendDetailClient,
  type CompetitionEmailSendListItemClient,
} from "../_lib/competitor-email";

const FINAL_EMAIL_TITLES = new Set([
  FINAL_EMAIL_CARD_TITLE,
  CHAMPIONSHIP_FINAL_EMAIL_CARD_TITLE,
]);

const optionalUrl = z
  .string()
  .max(2000)
  .transform((value) => value.trim() || null)
  .refine(
    (value) =>
      value == null ||
      /^https?:\/\//i.test(value) ||
      value.startsWith("/"),
    "Usa un enlace http(s) o una ruta que empiece con /",
  );

type ActionFail = { ok: false; message: string };
type ActionOk<T extends object = object> = {
  ok: true;
  message: string;
} & T;

async function assertFinalEmailCard(boardId: number, cardId: number) {
  const card = await assertCardOnBoard(boardId, cardId);
  if (!FINAL_EMAIL_TITLES.has(card.title.trim())) {
    throw new Error("Esta tarjeta no maneja el correo final");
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
      finalEmailSubject: true,
      finalEmailBody: true,
      finalEmailSurveyUrl: true,
      finalEmailCertificatesUrl: true,
      finalEmailPhotosUrl: true,
      finalEmailSentAt: true,
      finalEmailSentByUserId: true,
      finalEmailRecipientCount: true,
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

function qualitySurveyUrl(competitionId: number) {
  return `${getWebUrl()}/formularios/encuesta-de-calidad?competencia=${competitionId}`;
}

function buildSeedDraft(input: {
  competition: NonNullable<Awaited<ReturnType<typeof loadCompetitionForBoard>>>;
  sponsorNames: string[];
}) {
  const wcaId =
    wcaCompetitionIdFromUrl(input.competition.wcaCompetitionUrl) ??
    "COMPETENCIA";
  const wcaCompetitionUrl =
    input.competition.wcaCompetitionUrl?.trim() ||
    `https://www.worldcubeassociation.org/competitions/${wcaId}`;

  const competitionName =
    input.competition.name?.trim() || "la competencia";
  const defaultSurveyUrl = qualitySurveyUrl(input.competition.id);

  const templateInput = {
    competitionName,
    dateLabel: formatCompetitionDateLabel(
      input.competition.startDate,
      input.competition.endDate,
    ),
    placeLabel: placeLabel(
      input.competition.city,
      input.competition.state?.name,
    ),
    wcaCompetitionUrl,
    ilrUrl: competitionIlrUrl(wcaId),
    sponsorNames: input.sponsorNames,
    surveyUrl: defaultSurveyUrl,
    certificatesUrl: input.competition.finalEmailCertificatesUrl,
    photosUrl: input.competition.finalEmailPhotosUrl,
    includeBudgetSummaryPlaceholder: true,
  };

  return {
    subject:
      input.competition.finalEmailSubject?.trim() ||
      competitionThankYouSubject({ competitionName }),
    body:
      input.competition.finalEmailBody?.trim() ||
      competitionThankYouMarkdownBody(templateInput),
    certificatesUrl: input.competition.finalEmailCertificatesUrl ?? "",
    photosUrl: input.competition.finalEmailPhotosUrl ?? "",
  };
}

async function loadSponsorNames(competitionId: number) {
  const rows = await db
    .select({ name: competitionSponsors.name })
    .from(competitionSponsors)
    .where(eq(competitionSponsors.competitionId, competitionId))
    .orderBy(asc(competitionSponsors.name));
  return rows.map((row) => row.name);
}

function appendOptionalLinksToBody(
  body: string,
  links: {
    surveyUrl: string | null;
    certificatesUrl: string | null;
    photosUrl: string | null;
  },
) {
  const sections: string[] = [];
  const pushIfMissing = (
    url: string | null,
    title: string,
    blurb: string,
    linkLabel: string,
  ) => {
    const trimmed = url?.trim();
    if (!trimmed) return;
    if (body.includes(trimmed)) return;
    sections.push("", `## ${title}`, "", blurb, "", `[${linkLabel}](${trimmed})`);
  };

  pushIfMissing(
    links.certificatesUrl,
    "Reconocimientos digitales",
    "Hemos preparado reconocimientos digitales de participación para todos los competidores.",
    "Descargar reconocimientos",
  );
  pushIfMissing(
    links.photosUrl,
    "Fotografías del evento",
    "Si deseas revivir algunos momentos de la competencia, puedes consultar la galería aquí:",
    "Ver fotografías",
  );
  pushIfMissing(
    links.surveyUrl,
    "Encuesta de calidad",
    "Nos ayuda mucho conocer tu experiencia:",
    "Responder encuesta",
  );

  let next = body;
  if (!next.includes(BUDGET_SUMMARY_PLACEHOLDER)) {
    next = `${next.trimEnd()}\n\n## Resumen de gastos\n\nComo parte de nuestro compromiso con la transparencia, compartimos un resumen general del uso de la cuota de registro del evento:\n\n${BUDGET_SUMMARY_PLACEHOLDER}`;
  }

  if (sections.length === 0) return next;
  return `${next.trimEnd()}\n${sections.join("\n")}`;
}

/**
 * Public cost summary for the thank-you email and Correo Final card.
 * Only after the delegate closes Informe final de costos.
 */
async function loadBudgetSummaryForEmail(
  competitionId: number,
): Promise<BudgetSummaryEmailInput | null> {
  const sheet = await getCompetitionBudgetSheet(db, competitionId);
  if (!sheet || sheet.budget.status !== "closed") return null;
  return {
    lines: sheet.lines.map((line) => ({
      kind: line.kind,
      label: line.label,
      expectedCents: line.expectedCents,
      actualCents: line.actualCents,
    })),
    stage: "final",
    mxnPerUsd: sheet.wcaDuesEstimate.mxnPerUsd,
  };
}

async function renderFinalEmailDocument(input: {
  competition: NonNullable<Awaited<ReturnType<typeof loadCompetitionForBoard>>>;
  subject: string;
  body: string;
  certificatesUrl: string | null;
  photosUrl: string | null;
  budgetSummary: BudgetSummaryEmailInput | null;
}) {
  const bodyWithOptionalLinks = appendOptionalLinksToBody(input.body, {
    surveyUrl: qualitySurveyUrl(input.competition.id),
    certificatesUrl: input.certificatesUrl,
    photosUrl: input.photosUrl,
  });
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
    bodyHtml: `${markdownEmailBodyToHtml(bodyWithOptionalLinks, {
      budgetSummaryHtml: competitionBudgetSummaryTableHtml(input.budgetSummary),
    })}${teamFooter}`,
  });
}

export type FinalEmailDraftData = {
  subject: string;
  body: string;
  certificatesUrl: string;
  photosUrl: string;
  sponsorNames: string[];
  sentAt: string | null;
  sentRecipientCount: number | null;
  canSend: boolean;
  canRequestSend: boolean;
  canReview: boolean;
  pendingRequest: PendingCompetitionEmailRequestClient | null;
  wcaCompetitionUrl: string | null;
  history: CompetitionEmailSendListItemClient[];
  /** True when Informe final de costos is closed and has lines. */
  hasBudgetSummary: boolean;
  /** Same HTML table that goes into the thank-you email; null until closed. */
  budgetSummaryHtml: string | null;
};

export type FinalEmailPreview = {
  subject: string;
  /** Full HTML document exactly as recipients receive it. */
  html: string;
  fromName: string;
  fromAddress: string;
  /** Sender's address that receives replies; null when unavailable. */
  replyTo: string | null;
};

export async function loadFinalEmailCard(input: {
  boardId: number;
  cardId: number;
}): Promise<ActionFail | ActionOk<{ data: FinalEmailDraftData }>> {
  const session = await requireSessionOrUnauthorized();
  if (!(await canAccessBoard(session.user, input.boardId))) {
    return { ok: false, message: "No tienes acceso a este tablero" };
  }
  if (!(await boardHasToolsBeta(input.boardId))) {
    return { ok: false, message: BOARDS_TOOLS_DENIED_MESSAGE };
  }
  const userId = await resolveSessionUserId(session.user);
  await assertFinalEmailCard(input.boardId, input.cardId);

  const competition = await loadCompetitionForBoard(input.boardId);
  if (!competition) {
    return {
      ok: false,
      message: "Este tablero no está ligado a una competencia",
    };
  }

  const actor = await loadEmailActorForCompetition({
    competitionId: competition.id,
    userId,
    wcaId: session.user.wcaId,
  });
  const canSend = actor.canAccess;
  if (!canSend) {
    return {
      ok: true,
      message: "Borrador cargado",
      data: {
        subject: "",
        body: "",
        certificatesUrl: "",
        photosUrl: "",
        sponsorNames: [],
        sentAt: null,
        sentRecipientCount: null,
        canSend: false,
        canRequestSend: false,
        canReview: false,
        pendingRequest: null,
        wcaCompetitionUrl: competition.wcaCompetitionUrl,
        hasBudgetSummary: false,
        budgetSummaryHtml: null,
        history: [],
      },
    };
  }

  const [sponsorNames, budgetSummary] = await Promise.all([
    loadSponsorNames(competition.id),
    loadBudgetSummaryForEmail(competition.id),
  ]);
  const draft = buildSeedDraft({
    competition,
    sponsorNames,
  });

  const hasBudgetSummary = Boolean(
    budgetSummary && budgetSummary.lines.length > 0,
  );
  const history = await loadCompetitionEmailSendHistory({
    competitionId: competition.id,
    kind: "final",
  });
  const pendingRequest = await loadPendingEmailRequestClient({
    competitionId: competition.id,
    kind: "final",
  });

  return {
    ok: true,
    message: "Borrador cargado",
    data: {
      ...draft,
      sponsorNames,
      sentAt: competition.finalEmailSentAt?.toISOString() ?? null,
      sentRecipientCount: competition.finalEmailRecipientCount,
      canSend,
      canRequestSend: actor.canRequestSend,
      canReview: actor.isDelegate,
      pendingRequest,
      wcaCompetitionUrl: competition.wcaCompetitionUrl,
      hasBudgetSummary,
      budgetSummaryHtml: hasBudgetSummary
        ? competitionBudgetSummaryTableHtml(budgetSummary)
        : null,
      history,
    },
  };
}

export async function loadFinalEmailSendDetail(input: {
  boardId: number;
  cardId: number;
  sendId: number;
}): Promise<
  ActionFail | ActionOk<{ send: CompetitionEmailSendDetailClient }>
> {
  const session = await requireSessionOrUnauthorized();
  if (!(await canAccessBoard(session.user, input.boardId))) {
    return { ok: false, message: "No tienes acceso a este tablero" };
  }
  if (!(await boardHasToolsBeta(input.boardId))) {
    return { ok: false, message: BOARDS_TOOLS_DENIED_MESSAGE };
  }
  const userId = await resolveSessionUserId(session.user);
  await assertFinalEmailCard(input.boardId, input.cardId);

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
  if (!role.ok) return role;

  const send = await loadCompetitionEmailSendDetail({
    competitionId: competition.id,
    sendId: input.sendId,
    kind: "final",
  });
  if (!send) {
    return { ok: false, message: "No se encontró ese envío" };
  }
  return { ok: true, message: "Envío cargado", send };
}

const draftSchema = z.object({
  boardId: z.number().int().positive(),
  cardId: z.number().int().positive(),
  subject: z.string().trim().min(1).max(300),
  body: z.string().trim().min(1).max(20000),
  certificatesUrl: optionalUrl,
  photosUrl: optionalUrl,
});

export async function saveFinalEmailDraft(
  raw: z.input<typeof draftSchema>,
): Promise<ActionFail | ActionOk> {
  const parsed = draftSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, message: "Revisa el asunto, el cuerpo y los enlaces" };
  }
  const input = parsed.data;
  const actor = await requireBoardAccess(input.boardId);
  const betaDenied = await boardsToolsBetaDenial(input.boardId);
  if (betaDenied) {
    return { ok: false, message: betaDenied };
  }
  await assertFinalEmailCard(input.boardId, input.cardId);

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
    key: `boards:final-email-draft:user:${actor.id}`,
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
      finalEmailSubject: input.subject,
      finalEmailBody: input.body,
      finalEmailCertificatesUrl: input.certificatesUrl,
      finalEmailPhotosUrl: input.photosUrl,
      updatedAt: new Date(),
    })
    .where(eq(competitions.id, competition.id));

  await recordCardActivity(db, {
    cardId: input.cardId,
    actorId: actor.id,
    action: "card_updated",
    details: {
      tool: "final_email",
      summary: "guardó el borrador del correo final",
    },
  });

  await touchBoardUpdatedAt(input.boardId);
  revalidatePath(`/boards/${input.boardId}`);
  return { ok: true, message: "Borrador guardado" };
}

export async function previewFinalEmailRecipients(input: {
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
  await assertFinalEmailCard(input.boardId, input.cardId);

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
    key: `boards:final-email-preview:user:${actor.id}`,
    windowMs: 10 * 60 * 1000,
    max: 30,
  });
  if (!allowed) {
    return {
      ok: false,
      message: "Espera unos minutos antes de volver a consultar destinatarios",
    };
  }

  const loaded = await loadCompetedRecipientsForCompetition({
    userId: actor.id,
    competitionId: competition.id,
    wcaCompetitionUrl: competition.wcaCompetitionUrl,
  });
  if (!loaded.ok) return loaded;
  if (!loaded.hasResults) {
    return {
      ok: false,
      message:
        "Aún no hay resultados en el WCIF. El Correo Final solo se envía a quienes compitieron.",
    };
  }

  return {
    ok: true,
    message: `Se encontraron ${loaded.recipients.length} destinatarios que compitieron`,
    count: loaded.recipients.length,
    sampleNames: loaded.recipients.slice(0, 5).map((row) => row.name),
  };
}

const sendSchema = z.object({
  boardId: z.number().int().positive(),
  cardId: z.number().int().positive(),
  subject: z.string().trim().min(1).max(300),
  body: z.string().trim().min(1).max(20000),
  certificatesUrl: optionalUrl,
  photosUrl: optionalUrl,
  confirmResend: z.boolean().optional(),
  approvedRequestId: z.number().int().positive().optional(),
});

export async function sendFinalEmail(
  raw: z.input<typeof sendSchema>,
): Promise<
  ActionFail | ActionOk<{ recipientCount: number; requested?: boolean }>
> {
  const parsed = sendSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, message: "Revisa el asunto, el cuerpo y los enlaces" };
  }
  const input = parsed.data;
  const actor = await requireBoardAccess(input.boardId);
  const betaDenied = await boardsToolsBetaDenial(input.boardId);
  if (betaDenied) {
    return { ok: false, message: betaDenied };
  }
  await assertFinalEmailCard(input.boardId, input.cardId);

  const competition = await loadCompetitionForBoard(input.boardId);
  if (!competition) {
    return {
      ok: false,
      message: "Este tablero no está ligado a una competencia",
    };
  }

  const emailActor = await loadEmailActorForCompetition({
    competitionId: competition.id,
    userId: actor.id,
    wcaId: actor.wcaId,
  });
  if (!emailActor.canAccess) {
    return {
      ok: false,
      message:
        "Solo delegados u organizadores de la competencia pueden realizar esta acción.",
    };
  }

  const pending = await loadPendingEmailRequestClient({
    competitionId: competition.id,
    kind: "final",
  });
  const approvingPending =
    pending != null &&
    input.approvedRequestId === pending.id &&
    emailActor.isDelegate;
  if (pending && !approvingPending) {
    return { ok: false, message: pendingRequestBlocksSendMessage() };
  }

  if (competition.finalEmailSentAt && !input.confirmResend) {
    return {
      ok: false,
      message:
        "Este correo ya se envió. Confirma el reenvío si quieres mandarlo otra vez.",
    };
  }

  const [userLimit, competitionLimit] = await Promise.all([
    consumeRateLimit({
      key: `boards:final-email:user:${actor.id}`,
      windowMs: 60 * 60 * 1000,
      max: 5,
    }),
    consumeRateLimit({
      key: `boards:final-email:competition:${competition.id}`,
      windowMs: 24 * 60 * 60 * 1000,
      max: 3,
    }),
  ]);
  if (!userLimit.allowed || !competitionLimit.allowed) {
    return {
      ok: false,
      message: "Límite de envíos alcanzado. Inténtalo más tarde.",
    };
  }

  const loaded = await loadCompetedRecipientsForCompetition({
    userId: actor.id,
    competitionId: competition.id,
    wcaCompetitionUrl: competition.wcaCompetitionUrl,
  });
  if (!loaded.ok) return loaded;
  if (!loaded.hasResults) {
    return {
      ok: false,
      message:
        "Aún no hay resultados en el WCIF. El Correo Final solo se envía a quienes compitieron.",
    };
  }
  if (loaded.recipients.length === 0) {
    return {
      ok: false,
      message:
        "No hay competidores con resultados y correo en la WCA para esta competencia.",
    };
  }

  const sender = await db.query.user.findFirst({
    where: eq(user.id, actor.id),
    columns: { email: true, name: true },
  });
  const replyTo =
    sender && isDeliverableEmail(sender.email) ? sender.email : undefined;

  const budgetSummary = await loadBudgetSummaryForEmail(competition.id);

  // Persist the draft used for this send before mailing.
  await db
    .update(competitions)
    .set({
      finalEmailSubject: input.subject,
      finalEmailBody: input.body,
      finalEmailCertificatesUrl: input.certificatesUrl,
      finalEmailPhotosUrl: input.photosUrl,
      updatedAt: new Date(),
    })
    .where(eq(competitions.id, competition.id));

  const html = await renderFinalEmailDocument({
    competition,
    subject: input.subject,
    body: input.body,
    certificatesUrl: input.certificatesUrl,
    photosUrl: input.photosUrl,
    budgetSummary,
  });

  if (emailActor.canRequestSend && !approvingPending) {
    const requested = await requestCompetitionEmailSend({
      competitionId: competition.id,
      kind: "final",
      channel: "resend",
      requestedByUserId: actor.id,
      subject: input.subject,
      html,
      replyTo,
    });
    if (!requested.ok) return requested;
    revalidatePath(`/boards/${input.boardId}`);
    return {
      ok: true,
      message:
        "Solicitud enviada. Un delegado de la competencia debe aprobar el envío.",
      recipientCount: loaded.recipients.length,
      requested: true,
    };
  }

  if (!emailActor.canSendNow && !approvingPending) {
    return { ok: false, message: "No puedes enviar este correo." };
  }

  const batch = loaded.recipients.map((recipient) => ({
    to: recipient.email,
    subject: input.subject,
    html,
    replyTo,
  }));

  const sent = await sendEmails(batch);
  await persistCompetitionEmailBatchSend({
    competitionId: competition.id,
    kind: "final",
    subject: input.subject,
    html,
    replyTo,
    sentByUserId: actor.id,
    recipients: loaded.recipients,
    result: sent,
  });
  if (!sent.ok) {
    log.error("boards.final_email_send_failed", {
      competitionId: competition.id,
      userId: actor.id,
      attempted: loaded.recipients.length,
      sent: sent.sent,
    });
    return {
      ok: false,
      message:
        sent.sent > 0
          ? `El envío falló a mitad de camino (${sent.sent} enviados). Revisa Resend e inténtalo de nuevo.`
          : "No se pudo enviar el correo. Verifica RESEND_API_KEY e inténtalo de nuevo.",
    };
  }

  await db
    .update(competitions)
    .set({
      finalEmailSentAt: new Date(),
      finalEmailSentByUserId: actor.id,
      finalEmailRecipientCount: sent.sent,
      updatedAt: new Date(),
    })
    .where(eq(competitions.id, competition.id));

  await recordCardActivity(db, {
    cardId: input.cardId,
    actorId: actor.id,
    action: "card_updated",
    details: {
      tool: "final_email",
      summary: `envió el correo final a ${sent.sent} competidores`,
    },
  });

  await autoMoveCardToHecho({
    boardId: input.boardId,
    cardId: input.cardId,
    actor: { id: actor.id, name: actor.name },
    notifyReview: true,
  });

  if (approvingPending && pending) {
    await reviewCompetitionEmailSendRequest({
      requestId: pending.id,
      competitionId: competition.id,
      status: "approved",
      reviewedByUserId: actor.id,
    });
  }

  log.info("boards.final_email_sent", {
    competitionId: competition.id,
    userId: actor.id,
    recipientCount: sent.sent,
    wcaId: loaded.wcaId,
  });

  await touchBoardUpdatedAt(input.boardId);
  revalidatePath(`/boards/${input.boardId}`);
  return {
    ok: true,
    message: `Correo enviado a ${sent.sent} competidores`,
    recipientCount: sent.sent,
  };
}

export async function previewFinalEmail(
  raw: z.input<typeof draftSchema>,
): Promise<ActionFail | ActionOk<{ preview: FinalEmailPreview }>> {
  const parsed = draftSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, message: "Revisa el asunto, el cuerpo y los enlaces" };
  }
  const input = parsed.data;
  const actor = await requireBoardAccess(input.boardId);
  const betaDenied = await boardsToolsBetaDenial(input.boardId);
  if (betaDenied) {
    return { ok: false, message: betaDenied };
  }
  await assertFinalEmailCard(input.boardId, input.cardId);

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
    key: `boards:final-email-render:user:${actor.id}`,
    windowMs: 10 * 60 * 1000,
    max: 120,
  });
  if (!allowed) {
    return {
      ok: false,
      message: "Espera unos minutos antes de volver a actualizar la vista previa",
    };
  }

  const budgetSummary = await loadBudgetSummaryForEmail(competition.id);
  const html = await renderFinalEmailDocument({
    competition,
    subject: input.subject,
    body: input.body,
    certificatesUrl: input.certificatesUrl,
    photosUrl: input.photosUrl,
    budgetSummary,
  });

  const sender = await db.query.user.findFirst({
    where: eq(user.id, actor.id),
    columns: { email: true },
  });
  const replyTo =
    sender && isDeliverableEmail(sender.email) ? sender.email : null;

  return {
    ok: true,
    message: "Vista previa actualizada",
    preview: {
      subject: input.subject,
      html,
      fromName: EMAIL_FROM_NAME,
      fromAddress: EMAIL_FROM_ADDRESS,
      replyTo,
    },
  };
}

export async function previewFinalEmailHtml(
  raw: z.input<typeof draftSchema>,
): Promise<ActionFail | ActionOk<{ html: string }>> {
  const result = await previewFinalEmail(raw);
  if (!result.ok) return result;
  return { ok: true, message: result.message, html: result.preview.html };
}

export async function markFinalEmailSentManually(
  raw: z.input<typeof sendSchema>,
): Promise<
  ActionFail | ActionOk<{ recipientCount: number; requested?: boolean }>
> {
  const parsed = sendSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, message: "Revisa el asunto, el cuerpo y los enlaces" };
  }
  const input = parsed.data;
  const actor = await requireBoardAccess(input.boardId);
  const betaDenied = await boardsToolsBetaDenial(input.boardId);
  if (betaDenied) {
    return { ok: false, message: betaDenied };
  }
  await assertFinalEmailCard(input.boardId, input.cardId);

  const competition = await loadCompetitionForBoard(input.boardId);
  if (!competition) {
    return {
      ok: false,
      message: "Este tablero no está ligado a una competencia",
    };
  }

  const emailActor = await loadEmailActorForCompetition({
    competitionId: competition.id,
    userId: actor.id,
    wcaId: actor.wcaId,
  });
  if (!emailActor.canAccess) {
    return {
      ok: false,
      message:
        "Solo delegados u organizadores de la competencia pueden realizar esta acción.",
    };
  }

  const pending = await loadPendingEmailRequestClient({
    competitionId: competition.id,
    kind: "final",
  });
  const approvingPending =
    pending != null &&
    input.approvedRequestId === pending.id &&
    emailActor.isDelegate;
  if (pending && !approvingPending) {
    return { ok: false, message: pendingRequestBlocksSendMessage() };
  }

  if (competition.finalEmailSentAt && !input.confirmResend) {
    return {
      ok: false,
      message:
        "Este correo ya se marcó como enviado. Confirma si quieres actualizar el registro.",
    };
  }

  const loaded = await loadCompetedRecipientsForCompetition({
    userId: actor.id,
    competitionId: competition.id,
    wcaCompetitionUrl: competition.wcaCompetitionUrl,
  });
  if (!loaded.ok) return loaded;
  if (!loaded.hasResults) {
    return {
      ok: false,
      message:
        "Aún no hay resultados en el WCIF. El Correo Final solo cuenta a quienes compitieron.",
    };
  }

  const budgetSummary = await loadBudgetSummaryForEmail(competition.id);
  const html = await renderFinalEmailDocument({
    competition,
    subject: input.subject,
    body: input.body,
    certificatesUrl: input.certificatesUrl,
    photosUrl: input.photosUrl,
    budgetSummary,
  });

  if (emailActor.canRequestSend && !approvingPending) {
    await db
      .update(competitions)
      .set({
        finalEmailSubject: input.subject,
        finalEmailBody: input.body,
        finalEmailCertificatesUrl: input.certificatesUrl,
        finalEmailPhotosUrl: input.photosUrl,
        updatedAt: new Date(),
      })
      .where(eq(competitions.id, competition.id));
    const requested = await requestCompetitionEmailSend({
      competitionId: competition.id,
      kind: "final",
      channel: "manual",
      requestedByUserId: actor.id,
      subject: input.subject,
      html,
    });
    if (!requested.ok) return requested;
    revalidatePath(`/boards/${input.boardId}`);
    return {
      ok: true,
      message:
        "Solicitud enviada. Un delegado de la competencia debe aprobar el envío manual.",
      recipientCount: loaded.recipients.length,
      requested: true,
    };
  }

  if (!emailActor.canSendNow && !approvingPending) {
    return { ok: false, message: "No puedes marcar este correo como enviado." };
  }

  await persistCompetitionEmailSend({
    competitionId: competition.id,
    kind: "final",
    channel: "manual",
    status: "sent",
    subject: input.subject,
    html,
    sentByUserId: actor.id,
    recipients: loaded.recipients,
  });

  await db
    .update(competitions)
    .set({
      finalEmailSubject: input.subject,
      finalEmailBody: input.body,
      finalEmailCertificatesUrl: input.certificatesUrl,
      finalEmailPhotosUrl: input.photosUrl,
      finalEmailSentAt: new Date(),
      finalEmailSentByUserId: actor.id,
      finalEmailRecipientCount: loaded.recipients.length,
      updatedAt: new Date(),
    })
    .where(eq(competitions.id, competition.id));

  await recordCardActivity(db, {
    cardId: input.cardId,
    actorId: actor.id,
    action: "card_updated",
    details: {
      tool: "final_email",
      summary: `marcó el correo final como enviado manualmente (${loaded.recipients.length} destinatarios)`,
    },
  });

  if (approvingPending && pending) {
    await reviewCompetitionEmailSendRequest({
      requestId: pending.id,
      competitionId: competition.id,
      status: "approved",
      reviewedByUserId: actor.id,
    });
  }

  log.info("boards.final_email_marked_manual", {
    competitionId: competition.id,
    userId: actor.id,
    recipientCount: loaded.recipients.length,
  });

  await touchBoardUpdatedAt(input.boardId);
  revalidatePath(`/boards/${input.boardId}`);
  return {
    ok: true,
    message: `Marcado como enviado manualmente (${loaded.recipients.length} destinatarios)`,
    recipientCount: loaded.recipients.length,
  };
}

export async function approveFinalEmailSendRequest(input: {
  boardId: number;
  cardId: number;
  requestId: number;
}): Promise<
  ActionFail | ActionOk<{ recipientCount: number; requested?: boolean }>
> {
  const actor = await requireBoardAccess(input.boardId);
  const competition = await loadCompetitionForBoard(input.boardId);
  if (!competition) {
    return {
      ok: false,
      message: "Este tablero no está ligado a una competencia",
    };
  }
  const emailActor = await loadEmailActorForCompetition({
    competitionId: competition.id,
    userId: actor.id,
    wcaId: actor.wcaId,
  });
  if (!emailActor.isDelegate) {
    return { ok: false, message: "Solo un delegado puede aprobar el envío." };
  }
  const pending = await loadPendingEmailRequestClient({
    competitionId: competition.id,
    kind: "final",
  });
  if (!pending || pending.id !== input.requestId) {
    return { ok: false, message: "Esa solicitud ya no está pendiente." };
  }

  const draft = {
    boardId: input.boardId,
    cardId: input.cardId,
    subject: competition.finalEmailSubject?.trim() || pending.subject,
    body: competition.finalEmailBody?.trim() || "",
    certificatesUrl: competition.finalEmailCertificatesUrl ?? "",
    photosUrl: competition.finalEmailPhotosUrl ?? "",
    confirmResend: true,
    approvedRequestId: pending.id,
  };
  if (!draft.body) {
    return { ok: false, message: "El borrador guardado está vacío." };
  }

  if (pending.channel === "manual") {
    return markFinalEmailSentManually(draft);
  }
  return sendFinalEmail(draft);
}

export async function rejectFinalEmailSendRequest(input: {
  boardId: number;
  cardId: number;
  requestId: number;
}): Promise<ActionFail | ActionOk> {
  const actor = await requireBoardAccess(input.boardId);
  const betaDenied = await boardsToolsBetaDenial(input.boardId);
  if (betaDenied) {
    return { ok: false, message: betaDenied };
  }
  await assertFinalEmailCard(input.boardId, input.cardId);
  const competition = await loadCompetitionForBoard(input.boardId);
  if (!competition) {
    return {
      ok: false,
      message: "Este tablero no está ligado a una competencia",
    };
  }
  const emailActor = await loadEmailActorForCompetition({
    competitionId: competition.id,
    userId: actor.id,
    wcaId: actor.wcaId,
  });
  if (!emailActor.isDelegate) {
    return { ok: false, message: "Solo un delegado puede rechazar el envío." };
  }
  const reviewed = await reviewCompetitionEmailSendRequest({
    requestId: input.requestId,
    competitionId: competition.id,
    status: "rejected",
    reviewedByUserId: actor.id,
  });
  if (!reviewed.ok) return reviewed;
  revalidatePath(`/boards/${input.boardId}`);
  return {
    ok: true,
    message: "Solicitud rechazada. El borrador sigue editable.",
  };
}


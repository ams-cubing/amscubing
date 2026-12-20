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
  assertCompetitionDelegateOrOrganizer,
  formatCompetitionDateLabel,
  loadCompetitionLogoUrl,
  loadCompetedRecipientsForCompetition,
  placeLabel,
  teamFooterPeopleFromCompetition,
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
  const defaultSurveyUrl =
    input.competition.finalEmailSurveyUrl?.trim() ||
    `${getWebUrl()}/formularios/encuesta-de-calidad?competencia=${input.competition.id}`;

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
    surveyUrl: defaultSurveyUrl,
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
    summary: {
      actualIncomeCents: sheet.summary.actualIncomeCents,
      actualExpenseCents: sheet.summary.actualExpenseCents,
      actualNetCents: sheet.summary.actualNetCents,
    },
    mxnPerUsd: sheet.wcaDuesEstimate.mxnPerUsd,
  };
}

async function renderFinalEmailDocument(input: {
  competition: NonNullable<Awaited<ReturnType<typeof loadCompetitionForBoard>>>;
  subject: string;
  body: string;
  surveyUrl: string | null;
  certificatesUrl: string | null;
  photosUrl: string | null;
  budgetSummary: BudgetSummaryEmailInput | null;
}) {
  const bodyWithOptionalLinks = appendOptionalLinksToBody(input.body, {
    surveyUrl: input.surveyUrl,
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
  surveyUrl: string;
  certificatesUrl: string;
  photosUrl: string;
  sponsorNames: string[];
  sentAt: string | null;
  sentRecipientCount: number | null;
  canSend: boolean;
  wcaCompetitionUrl: string | null;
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

  const role = await assertCompetitionDelegateOrOrganizer({
    competitionId: competition.id,
    userId,
    wcaId: session.user.wcaId,
  });
  const canSend = role.ok;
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

  return {
    ok: true,
    message: "Borrador cargado",
    data: {
      ...draft,
      sponsorNames,
      sentAt: competition.finalEmailSentAt?.toISOString() ?? null,
      sentRecipientCount: competition.finalEmailRecipientCount,
      canSend,
      wcaCompetitionUrl: competition.wcaCompetitionUrl,
      hasBudgetSummary,
      budgetSummaryHtml: hasBudgetSummary
        ? competitionBudgetSummaryTableHtml(budgetSummary)
        : null,
    },
  };
}

const draftSchema = z.object({
  boardId: z.number().int().positive(),
  cardId: z.number().int().positive(),
  subject: z.string().trim().min(1).max(300),
  body: z.string().trim().min(1).max(20000),
  surveyUrl: optionalUrl,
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
      finalEmailSurveyUrl: input.surveyUrl,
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
  surveyUrl: optionalUrl,
  certificatesUrl: optionalUrl,
  photosUrl: optionalUrl,
  confirmResend: z.boolean().optional(),
});

export async function sendFinalEmail(
  raw: z.input<typeof sendSchema>,
): Promise<ActionFail | ActionOk<{ recipientCount: number }>> {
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

  const role = await assertCompetitionDelegateOrOrganizer({
    competitionId: competition.id,
    userId: actor.id,
    wcaId: actor.wcaId,
  });
  if (!role.ok) return role;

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
      finalEmailSurveyUrl: input.surveyUrl,
      finalEmailCertificatesUrl: input.certificatesUrl,
      finalEmailPhotosUrl: input.photosUrl,
      updatedAt: new Date(),
    })
    .where(eq(competitions.id, competition.id));

  const html = await renderFinalEmailDocument({
    competition,
    subject: input.subject,
    body: input.body,
    surveyUrl: input.surveyUrl,
    certificatesUrl: input.certificatesUrl,
    photosUrl: input.photosUrl,
    budgetSummary,
  });
  const batch = loaded.recipients.map((recipient) => ({
    to: recipient.email,
    subject: input.subject,
    html,
    replyTo,
  }));

  const sent = await sendEmails(batch);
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
    surveyUrl: input.surveyUrl,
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
): Promise<ActionFail | ActionOk<{ recipientCount: number }>> {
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

  const role = await assertCompetitionDelegateOrOrganizer({
    competitionId: competition.id,
    userId: actor.id,
    wcaId: actor.wcaId,
  });
  if (!role.ok) return role;

  if (competition.finalEmailSentAt && !input.confirmResend) {
    return {
      ok: false,
      message:
        "Este correo ya se marcó como enviado. Confirma si quieres actualizar el registro.",
    };
  }

  const loaded = await loadCompetedRecipientsForCompetition({
    userId: actor.id,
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

  await db
    .update(competitions)
    .set({
      finalEmailSubject: input.subject,
      finalEmailBody: input.body,
      finalEmailSurveyUrl: input.surveyUrl,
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


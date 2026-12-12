"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { db } from "@workspace/db";
import {
  BOARDS_TOOLS_DENIED_MESSAGE,
  competitionHasBoardsToolsBeta,
} from "@workspace/db/beta-features";
import { consumeRateLimit } from "@workspace/db/rate-limit";
import { competitions, user } from "@workspace/db/schema";
import {
  competitionTeamEmailFooterHtml,
  isDeliverableEmail,
  markdownEmailBodyToHtml,
  renderEmailLayout,
  sendEmails,
} from "@workspace/email";
import { log } from "@workspace/server/log";

import { requireDelegate } from "@/lib/session";

import {
  loadCompetitionForCustomEmail,
  loadCompetitionLogoUrl,
  loadRecipientsForCompetition,
  teamFooterPeopleFromCompetition,
} from "../_lib/competitor-email";

type ActionFail = { ok: false; message: string };
type ActionOk<T extends object = object> = {
  ok: true;
  message: string;
} & T;

async function requireCustomEmailDelegate(competitionId: number) {
  const auth = await requireDelegate();
  if (!auth.ok) {
    return {
      ok: false as const,
      message: auth.message ?? "Solo delegados",
    };
  }

  const competition = await loadCompetitionForCustomEmail(competitionId);
  if (!competition) {
    return { ok: false as const, message: "Competencia no encontrada" };
  }

  if (!(await competitionHasBoardsToolsBeta(db, competition.boardId))) {
    return { ok: false as const, message: BOARDS_TOOLS_DENIED_MESSAGE };
  }

  return {
    ok: true as const,
    actor: auth.session.user,
    competition,
  };
}

function defaultSubject(competitionName: string) {
  return `[AMS] ${competitionName}`;
}

function defaultBody(competitionName: string) {
  return `Hola,\n\nTe escribimos con un aviso sobre **${competitionName}**.\n\n`;
}

async function buildCustomEmailHtml(input: {
  competition: NonNullable<
    Awaited<ReturnType<typeof loadCompetitionForCustomEmail>>
  >;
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
  wcaCompetitionUrl: string | null;
};

export async function loadCustomEmailDraft(input: {
  competitionId: number;
}): Promise<ActionFail | ActionOk<{ data: CustomEmailDraftData }>> {
  const gate = await requireCustomEmailDelegate(input.competitionId);
  if (!gate.ok) return gate;

  const competitionName = gate.competition.name?.trim() || "la competencia";

  return {
    ok: true,
    message: "Borrador cargado",
    data: {
      subject:
        gate.competition.customEmailSubject?.trim() ||
        defaultSubject(competitionName),
      body:
        gate.competition.customEmailBody?.trim() ||
        defaultBody(competitionName),
      sentAt: gate.competition.customEmailSentAt?.toISOString() ?? null,
      sentRecipientCount: gate.competition.customEmailRecipientCount,
      wcaCompetitionUrl: gate.competition.wcaCompetitionUrl,
    },
  };
}

const draftSchema = z.object({
  competitionId: z.number().int().positive(),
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
  const gate = await requireCustomEmailDelegate(input.competitionId);
  if (!gate.ok) return gate;

  const { allowed } = await consumeRateLimit({
    key: `calendar:custom-email-draft:user:${gate.actor.id}`,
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
    .where(eq(competitions.id, gate.competition.id));

  revalidatePath(`/panel/competencias/${input.competitionId}`);
  revalidatePath(
    `/panel/competencias/${input.competitionId}/correos/personalizado`,
  );
  return { ok: true, message: "Borrador guardado" };
}

export async function previewCustomEmailRecipients(input: {
  competitionId: number;
}): Promise<
  ActionFail | ActionOk<{ count: number; sampleNames: string[] }>
> {
  const gate = await requireCustomEmailDelegate(input.competitionId);
  if (!gate.ok) return gate;

  const { allowed } = await consumeRateLimit({
    key: `calendar:custom-email-preview:user:${gate.actor.id}`,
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
    userId: gate.actor.id,
    wcaCompetitionUrl: gate.competition.wcaCompetitionUrl,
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
  competitionId: number;
  subject: string;
  body: string;
}): Promise<ActionFail | ActionOk<{ html: string }>> {
  const gate = await requireCustomEmailDelegate(input.competitionId);
  if (!gate.ok) return gate;

  const subject = input.subject.trim();
  const body = input.body.trim();
  if (!subject || !body) {
    return { ok: false, message: "Revisa el asunto y el cuerpo" };
  }

  const html = await buildCustomEmailHtml({
    competition: gate.competition,
    subject,
    body,
  });
  return { ok: true, message: "Vista previa lista", html };
}

const sendSchema = z.object({
  competitionId: z.number().int().positive(),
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
  const gate = await requireCustomEmailDelegate(input.competitionId);
  if (!gate.ok) return gate;

  if (gate.competition.customEmailSentAt && !input.confirmResend) {
    return {
      ok: false,
      message:
        "Este correo ya se envió. Confirma el reenvío si quieres mandarlo otra vez.",
    };
  }

  const [userLimit, competitionLimit] = await Promise.all([
    consumeRateLimit({
      key: `calendar:custom-email:user:${gate.actor.id}`,
      windowMs: 60 * 60 * 1000,
      max: 5,
    }),
    consumeRateLimit({
      key: `calendar:custom-email:competition:${gate.competition.id}`,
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
    userId: gate.actor.id,
    wcaCompetitionUrl: gate.competition.wcaCompetitionUrl,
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
    where: eq(user.id, gate.actor.id),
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
    .where(eq(competitions.id, gate.competition.id));

  const html = await buildCustomEmailHtml({
    competition: gate.competition,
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
    log.error("calendar.custom_email_send_failed", {
      competitionId: gate.competition.id,
      userId: gate.actor.id,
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
      customEmailSentByUserId: gate.actor.id,
      customEmailRecipientCount: sent.sent,
      updatedAt: new Date(),
    })
    .where(eq(competitions.id, gate.competition.id));

  log.info("calendar.custom_email_sent", {
    competitionId: gate.competition.id,
    userId: gate.actor.id,
    recipientCount: sent.sent,
    wcaId: loaded.wcaId,
  });

  revalidatePath(`/panel/competencias/${input.competitionId}`);
  revalidatePath(
    `/panel/competencias/${input.competitionId}/correos/personalizado`,
  );
  return {
    ok: true,
    message: `Correo enviado a ${sent.sent} competidores`,
    recipientCount: sent.sent,
  };
}

const markManualSchema = z.object({
  competitionId: z.number().int().positive(),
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
  const gate = await requireCustomEmailDelegate(input.competitionId);
  if (!gate.ok) return gate;

  if (gate.competition.customEmailSentAt && !input.confirmResend) {
    return {
      ok: false,
      message:
        "Este correo ya se marcó como enviado. Confirma si quieres actualizar el registro.",
    };
  }

  let recipientCount = input.recipientCount;
  if (recipientCount == null) {
    const loaded = await loadRecipientsForCompetition({
      userId: gate.actor.id,
      wcaCompetitionUrl: gate.competition.wcaCompetitionUrl,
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
      customEmailSentByUserId: gate.actor.id,
      customEmailRecipientCount: recipientCount,
      updatedAt: new Date(),
    })
    .where(eq(competitions.id, gate.competition.id));

  log.info("calendar.custom_email_marked_manual", {
    competitionId: gate.competition.id,
    userId: gate.actor.id,
    recipientCount,
  });

  revalidatePath(`/panel/competencias/${input.competitionId}`);
  revalidatePath(
    `/panel/competencias/${input.competitionId}/correos/personalizado`,
  );
  return {
    ok: true,
    message: `Marcado como enviado manualmente (${recipientCount} destinatarios)`,
    recipientCount,
  };
}

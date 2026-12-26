"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { db } from "@workspace/db";
import { recordCardActivity } from "@workspace/db/card-activity";
import {
  addCompetitionStaff,
  CompetitionStaffError,
  listCompetitionStaff,
  listIncompleteStaffRecipients,
  removeCompetitionStaff,
  updateCompetitionStaff,
  type CompetitionStaffEntry,
} from "@workspace/db/competition-staff";
import { recommendedStaffMinimum } from "@workspace/db/competition-format-rules";
import { consumeRateLimit } from "@workspace/db/rate-limit";
import { boards, competitions, notifications, user } from "@workspace/db/schema";
import { STAFF_ACTIVITIES } from "@workspace/db/staff-labels";
import {
  isDeliverableEmail,
  sendEmails,
  staffCourseReminderEmail,
  staffCourseReminderSubject,
} from "@workspace/email";
import { log } from "@workspace/server/log";

import { canAccessBoard } from "@/lib/boards";
import { requireSessionOrUnauthorized } from "@/lib/session";
import { getCoursesUrl } from "@/lib/urls";
import {
  fetchWcaPersonName,
  normalizeStaffWcaId,
} from "@/lib/wca-person";
import { autoMoveCardToHecho } from "../_lib/auto-move-card";
import {
  assertCardOnBoard,
  requireBoardAccess,
  touchBoardUpdatedAt,
} from "../_lib/board-access";
import {
  BOARDS_TOOLS_DENIED_MESSAGE,
  boardsToolsBetaDenial,
  boardHasToolsBeta,
} from "../_lib/boards-tools-beta";
import { staffCardMode } from "../_lib/staff-cards";

export type StaffRosterData = {
  course: { title: string; url: string } | null;
  members: CompetitionStaffEntry[];
};

export type StaffRosterResult =
  | { ok: true; data: StaffRosterData | null }
  | { ok: false; message: string };

export type StaffRosterMutationResult =
  | { ok: true; message: string; data: StaffRosterData }
  | { ok: false; message: string };

export type StaffWcaLookupResult =
  | { ok: true; wcaId: string; name: string }
  | { ok: false; message: string };

async function staffCardCompetition(boardId: number, cardId: number) {
  const card = await assertCardOnBoard(boardId, cardId);
  if (!staffCardMode(card.title)) {
    throw new Error("Esta tarjeta no maneja la lista de staff");
  }
  const board = await db.query.boards.findFirst({
    where: eq(boards.id, boardId),
    columns: { competitionId: true },
  });
  return board?.competitionId ?? null;
}

async function loadRoster(competitionId: number): Promise<StaffRosterData> {
  const { course, members } = await listCompetitionStaff(db, competitionId);
  return {
    course: course
      ? {
          title: course.title,
          url: `${getCoursesUrl()}/cursos/${encodeURIComponent(course.slug)}`,
        }
      : null,
    members,
  };
}

async function maybeAutoMoveStaffCard(input: {
  boardId: number;
  cardId: number;
  competitionId: number;
  actor: { id: string; name: string | null };
  members: CompetitionStaffEntry[];
}) {
  const card = await assertCardOnBoard(input.boardId, input.cardId);
  const mode = staffCardMode(card.title);
  if (!mode) return;

  if (mode === "planning") {
    const competition = await db.query.competitions.findFirst({
      where: eq(competitions.id, input.competitionId),
      columns: { stationCount: true, zoneCount: true },
    });
    if (competition?.stationCount == null) return;
    const minimum = recommendedStaffMinimum({
      stationCount: competition.stationCount,
      zoneCount: competition.zoneCount ?? 1,
    });
    if (input.members.length < minimum) return;
  } else {
    if (
      input.members.length === 0 ||
      !input.members.every((member) => member.course?.status === "completed")
    ) {
      return;
    }
  }

  await autoMoveCardToHecho({
    boardId: input.boardId,
    cardId: input.cardId,
    actor: input.actor,
    notifyReview: true,
  });
}

/** Read-only: also works on archived boards. */
export async function loadStaffRosterCard(input: {
  boardId: number;
  cardId: number;
}): Promise<StaffRosterResult> {
  const session = await requireSessionOrUnauthorized();
  if (!(await canAccessBoard(session.user, input.boardId))) {
    return { ok: false, message: "No tienes acceso a este tablero" };
  }
  if (!(await boardHasToolsBeta(input.boardId))) {
    return { ok: false, message: BOARDS_TOOLS_DENIED_MESSAGE };
  }
  const competitionId = await staffCardCompetition(input.boardId, input.cardId);
  if (!competitionId) return { ok: true, data: null };
  return { ok: true, data: await loadRoster(competitionId) };
}

const cardSchema = z.object({
  boardId: z.number().int().positive(),
  cardId: z.number().int().positive(),
});

const saveSchema = cardSchema.extend({
  memberId: z.number().int().positive().optional(),
  name: z.string().max(200).optional(),
  wcaId: z.string().max(20).optional(),
  email: z.string().max(254).optional(),
  activities: z.array(z.enum(STAFF_ACTIVITIES)).max(STAFF_ACTIVITIES.length),
});

const lookupSchema = cardSchema.extend({
  wcaId: z.string().max(20),
});

const removeSchema = cardSchema.extend({
  memberId: z.number().int().positive(),
});

async function prepareMutation(boardId: number, cardId: number) {
  const actor = await requireBoardAccess(boardId);
  const betaDenied = await boardsToolsBetaDenial(boardId);
  if (betaDenied) {
    return { ok: false as const, message: betaDenied };
  }
  const competitionId = await staffCardCompetition(boardId, cardId);
  if (!competitionId) {
    return {
      ok: false as const,
      message: "Este tablero no está ligado a una competencia",
    };
  }
  const { allowed } = await consumeRateLimit({
    key: `boards:staff-roster:user:${actor.id}`,
    windowMs: 10 * 60 * 1000,
    max: 120,
  });
  if (!allowed) {
    return {
      ok: false as const,
      message: "Espera unos minutos antes de seguir editando la lista de staff",
    };
  }
  return { ok: true as const, actor, competitionId };
}

async function resolveStaffNameFromWcaId(
  wcaId: string,
): Promise<StaffWcaLookupResult> {
  const lookup = await fetchWcaPersonName(wcaId);
  if (lookup.ok) return lookup;
  if (lookup.reason === "invalid") {
    return { ok: false, message: "WCA ID inválido (ej. 2016TORO03)" };
  }
  if (lookup.reason === "not_found") {
    return { ok: false, message: "No se encontró esa persona en la WCA" };
  }

  const normalized = normalizeStaffWcaId(wcaId);
  if (!normalized) {
    return { ok: false, message: "WCA ID inválido (ej. 2016TORO03)" };
  }
  const local = await db.query.user.findFirst({
    where: eq(user.wcaId, normalized),
    columns: { name: true },
  });
  const localName = local?.name?.trim().replace(/\s+/g, " ");
  if (localName) {
    return { ok: true, wcaId: normalized, name: localName };
  }
  return { ok: false, message: "No se pudo consultar la WCA" };
}

export async function lookupStaffWcaPerson(
  raw: z.input<typeof lookupSchema>,
): Promise<StaffWcaLookupResult> {
  const parsed = lookupSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, message: "WCA ID inválido (ej. 2016TORO03)" };
  }
  const input = parsed.data;
  const actor = await requireBoardAccess(input.boardId);
  const betaDenied = await boardsToolsBetaDenial(input.boardId);
  if (betaDenied) return { ok: false, message: betaDenied };
  const competitionId = await staffCardCompetition(input.boardId, input.cardId);
  if (!competitionId) {
    return {
      ok: false,
      message: "Este tablero no está ligado a una competencia",
    };
  }

  const { allowed } = await consumeRateLimit({
    key: `boards:staff-wca-lookup:user:${actor.id}`,
    windowMs: 10 * 60 * 1000,
    max: 60,
  });
  if (!allowed) {
    return {
      ok: false,
      message: "Espera unos minutos antes de seguir buscando WCA IDs",
    };
  }

  return resolveStaffNameFromWcaId(input.wcaId);
}

export async function saveStaffMemberFromCard(
  raw: z.input<typeof saveSchema>,
): Promise<StaffRosterMutationResult> {
  const parsed = saveSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, message: "Revisa los datos de la persona" };
  }
  const input = parsed.data;
  const prepared = await prepareMutation(input.boardId, input.cardId);
  if (!prepared.ok) return prepared;
  const { actor, competitionId } = prepared;

  const wcaId = input.wcaId?.trim() || "";
  let name = input.name ?? "";
  if (wcaId) {
    const resolved = await resolveStaffNameFromWcaId(wcaId);
    if (!resolved.ok) return resolved;
    name = resolved.name;
  }

  const member = {
    name,
    wcaId: wcaId || undefined,
    email: input.email,
    activities: input.activities,
  };
  try {
    if (input.memberId) {
      await updateCompetitionStaff(db, {
        competitionId,
        memberId: input.memberId,
        member,
      });
    } else {
      await addCompetitionStaff(db, {
        competitionId,
        actorId: actor.id,
        member,
      });
    }
  } catch (error) {
    if (error instanceof CompetitionStaffError) {
      return { ok: false, message: error.message };
    }
    throw error;
  }

  const savedName = name.trim() || "una persona";
  await recordCardActivity(db, {
    cardId: input.cardId,
    actorId: actor.id,
    action: "card_updated",
    details: {
      tool: "staff_roster",
      summary: input.memberId
        ? `actualizó a ${savedName} en la lista de staff`
        : `agregó a ${savedName} a la lista de staff`,
    },
  });

  log.info(
    input.memberId
      ? "boards.staff_roster.updated"
      : "boards.staff_roster.added",
    {
      boardId: input.boardId,
      competitionId,
      memberId: input.memberId,
      actorId: actor.id,
    },
  );

  const data = await loadRoster(competitionId);
  await maybeAutoMoveStaffCard({
    boardId: input.boardId,
    cardId: input.cardId,
    competitionId,
    actor: { id: actor.id, name: actor.name },
    members: data.members,
  });
  await touchBoardUpdatedAt(input.boardId);
  revalidatePath(`/boards/${input.boardId}`);

  return {
    ok: true,
    message: input.memberId ? "Datos actualizados" : "Agregado a la lista",
    data,
  };
}

export async function removeStaffMemberFromCard(
  raw: z.input<typeof removeSchema>,
): Promise<StaffRosterMutationResult> {
  const parsed = removeSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, message: "Solicitud inválida" };
  }
  const input = parsed.data;
  const prepared = await prepareMutation(input.boardId, input.cardId);
  if (!prepared.ok) return prepared;
  const { actor, competitionId } = prepared;

  try {
    await removeCompetitionStaff(db, {
      competitionId,
      memberId: input.memberId,
    });
  } catch (error) {
    if (error instanceof CompetitionStaffError) {
      return { ok: false, message: error.message };
    }
    throw error;
  }

  await recordCardActivity(db, {
    cardId: input.cardId,
    actorId: actor.id,
    action: "card_updated",
    details: {
      tool: "staff_roster",
      summary: "quitó a una persona de la lista de staff",
    },
  });

  log.info("boards.staff_roster.removed", {
    boardId: input.boardId,
    competitionId,
    memberId: input.memberId,
    actorId: actor.id,
  });

  const data = await loadRoster(competitionId);
  await maybeAutoMoveStaffCard({
    boardId: input.boardId,
    cardId: input.cardId,
    competitionId,
    actor: { id: actor.id, name: actor.name },
    members: data.members,
  });
  await touchBoardUpdatedAt(input.boardId);
  revalidatePath(`/boards/${input.boardId}`);

  return {
    ok: true,
    message: "Quitado de la lista",
    data,
  };
}

export type NotifyIncompleteStaffResult =
  | { ok: true; message: string }
  | { ok: false; message: string };

export async function notifyIncompleteStaffFromCard(
  raw: z.input<typeof cardSchema>,
): Promise<NotifyIncompleteStaffResult> {
  const parsed = cardSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, message: "Solicitud inválida" };
  }
  const input = parsed.data;
  const actor = await requireBoardAccess(input.boardId);
  const betaDenied = await boardsToolsBetaDenial(input.boardId);
  if (betaDenied) return { ok: false, message: betaDenied };

  const card = await assertCardOnBoard(input.boardId, input.cardId);
  if (staffCardMode(card.title) !== "training") {
    return {
      ok: false,
      message: "Esta acción solo está disponible en la tarjeta de capacitación",
    };
  }

  const board = await db.query.boards.findFirst({
    where: eq(boards.id, input.boardId),
    columns: { competitionId: true },
  });
  const competitionId = board?.competitionId ?? null;
  if (!competitionId) {
    return {
      ok: false,
      message: "Este tablero no está ligado a una competencia",
    };
  }

  const { allowed } = await consumeRateLimit({
    key: `boards:staff-notify:comp:${competitionId}`,
    windowMs: 60 * 60 * 1000,
    max: 3,
  });
  if (!allowed) {
    return {
      ok: false,
      message:
        "Ya enviaste recordatorios recientemente. Espera una hora antes de volver a enviar.",
    };
  }

  const [competition, { course, recipients }] = await Promise.all([
    db.query.competitions.findFirst({
      where: eq(competitions.id, competitionId),
      columns: { name: true, city: true },
    }),
    listIncompleteStaffRecipients(db, competitionId),
  ]);

  if (!course) {
    return {
      ok: false,
      message: "El curso de staff no está publicado todavía",
    };
  }

  if (recipients.length === 0) {
    return {
      ok: false,
      message: "Todo el staff ya completó el curso",
    };
  }

  const competitionName =
    competition?.name?.trim() || competition?.city?.trim() || "tu competencia";
  const courseUrl = `${getCoursesUrl()}/cursos/${encodeURIComponent(course.slug)}`;

  const uniqueUserIds = [
    ...new Set(
      recipients
        .map((r) => r.userId)
        .filter((id): id is string => Boolean(id)),
    ),
  ];

  if (uniqueUserIds.length > 0) {
    await db.insert(notifications).values(
      uniqueUserIds.map((recipientId) => ({
        recipientId,
        actorId: actor.id,
        type: "staff_course_reminder" as const,
        title: `Completa ${course.title} para ${competitionName}`,
        href: courseUrl,
        payload: {
          boardId: input.boardId,
          cardId: input.cardId,
          competitionId,
          courseId: course.id,
          courseTitle: course.title,
          actorName: actor.name ?? undefined,
        },
      })),
    );
  }

  const emailByAddress = new Map<string, string>();
  for (const r of recipients) {
    if (isDeliverableEmail(r.email)) {
      const normalized = r.email.trim().toLowerCase();
      if (!emailByAddress.has(normalized)) {
        emailByAddress.set(normalized, r.name);
      }
    }
  }

  const emailInputs = [...emailByAddress.entries()].map(([to, name]) => ({
    to,
    subject: staffCourseReminderSubject({ competitionName }),
    html: staffCourseReminderEmail({
      recipientName: name,
      competitionName,
      courseTitle: course.title,
      courseUrl,
    }),
    context: "staff_course_reminder",
  }));

  const emailResult =
    emailInputs.length > 0
      ? await sendEmails(emailInputs)
      : { ok: true as const, sent: 0, skippedInvalid: 0, failedCount: 0 };

  const uncontactable = recipients.filter(
    (r) => !r.userId && !isDeliverableEmail(r.email),
  ).length;

  await recordCardActivity(db, {
    cardId: input.cardId,
    actorId: actor.id,
    action: "card_updated",
    details: {
      tool: "staff_roster",
      summary: `envió recordatorio de curso a ${recipients.length} persona(s) de staff pendiente(s)`,
    },
  });

  log.info("boards.staff_roster.notified", {
    boardId: input.boardId,
    competitionId,
    actorId: actor.id,
    pendingCount: recipients.length,
    inAppCount: uniqueUserIds.length,
    emailsSent: emailResult.sent,
    emailsFailed: emailResult.failedCount,
    uncontactable,
  });

  await touchBoardUpdatedAt(input.boardId);
  revalidatePath(`/boards/${input.boardId}`);

  const parts: string[] = [];
  if (uniqueUserIds.length > 0) {
    parts.push(`${uniqueUserIds.length} notificación(es) en plataforma`);
  }
  if (emailResult.sent > 0) {
    parts.push(`${emailResult.sent} correo(s) enviado(s)`);
  }
  if (emailResult.failedCount > 0) {
    parts.push(
      `${emailResult.failedCount} correo(s) fallaron y quedaron guardados para reintentar`,
    );
  }
  if (uncontactable > 0) {
    parts.push(`${uncontactable} sin cuenta ni correo`);
  }

  return {
    ok: true,
    message:
      parts.length > 0
        ? `Recordatorio procesado: ${parts.join(", ")}.`
        : "No se pudo contactar a nadie porque no tienen cuenta AMS ni correo.",
  };
}

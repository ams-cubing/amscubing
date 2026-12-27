import { and, count, desc, eq, gte, inArray, isNull, sql } from "drizzle-orm";

import { isDelegatesBoard } from "./delegates-board";
import { db } from "./index";
import {
  boardMembers,
  boards,
  competitionDelegates,
  competitionOrganizers,
  notifications,
  type NotificationPayload,
  type NotificationType,
  user,
} from "./schema";

export type AppUrls = {
  calendarUrl: string;
  boardsUrl: string;
};

export type NotificationUser = {
  id: string;
  role: "delegate" | "user" | "editor";
  wcaId: string | null;
};

export type NewNotificationRow = {
  recipientId: string;
  actorId?: string | null;
  type: NotificationType;
  title: string;
  href: string;
  payload?: NotificationPayload | null;
};

type DbOrTx = Pick<typeof db, "insert" | "select" | "update" | "query">;

const PUBLIC_STATUS_LABELS: Record<string, string> = {
  open: "Fecha Abierta",
  reserved: "Fecha Reservada",
  confirmed: "Sede Confirmada",
  announced: "Anunciada",
  suspended: "Suspendida",
  unavailable: "No disponible",
};

const INTERNAL_STATUS_LABELS: Record<string, string> = {
  asked_for_help: "Solicitando ayuda",
  looking_for_venue: "Buscando sede",
  venue_found: "Sede encontrada",
  wca_approved: "Aprobado por la WCA",
  registration_open: "Registro abierto",
  celebrated: "Celebrado",
  cancelled: "Cancelado",
};

export function formatPublicStatusLabel(status: string) {
  return PUBLIC_STATUS_LABELS[status] ?? status;
}

export function formatInternalStatusLabel(status: string) {
  return INTERNAL_STATUS_LABELS[status] ?? status;
}

function competitionLabel(ctx: { city?: string }) {
  return ctx.city?.trim() || "una competencia";
}

export function formatNotificationTitle(
  type: NotificationType,
  ctx: {
    cardTitle?: string;
    boardName?: string;
    city?: string;
    actorName?: string;
    statusLabel?: string;
    postTitle?: string;
    courseTitle?: string;
    roleLabel?: string;
    equipmentLabel?: string;
  },
) {
  const post = ctx.postTitle?.trim() || "una entrada";
  const course = ctx.courseTitle?.trim() || "un curso";
  const card = ctx.cardTitle?.trim() || "una tarjeta";
  const board = ctx.boardName?.trim() || "un tablero";
  const actor = ctx.actorName?.trim() || "Alguien";
  const city = competitionLabel(ctx);
  const equipment = ctx.equipmentLabel?.trim() || "equipo de competencia";

  switch (type) {
    case "card_assigned":
      return `Te asignaron a «${card}»`;
    case "card_comment":
      return `Nuevo comentario en «${card}»`;
    case "card_mention":
      return `${actor} te mencionó en «${card}»`;
    case "card_ready_for_review":
      return `${actor} marcó «${card}» como hecho — revisión pendiente`;
    case "board_member_joined":
      return `${actor} se unió a ${board}`;
    case "delegate_added":
      return `Te asignaron como delegado en ${city}`;
    case "delegate_removed":
      return `Te removieron como delegado de ${city}`;
    case "organizer_added":
      return `Te asignaron como organizador en ${city}`;
    case "organizer_removed":
      return `Te removieron como organizador de ${city}`;
    case "competition_status_changed":
      return `Estatus: ${ctx.statusLabel ?? "actualizado"} — ${city}`;
    case "competition_readiness":
      return `Tablero listo: ${ctx.statusLabel ?? "revisar estatus"} — ${city}`;
    case "date_requested":
      return `Confirma solicitud de fecha: ${city}`;
    case "date_request_accepted":
      return `Delegado confirmado: ${city}`;
    case "date_request_declined":
      return ctx.statusLabel
        ? `${ctx.statusLabel} — ${city}`
        : `Actualización de solicitud de fecha: ${city}`;
    case "ultimatum_sent":
      return `Ultimátum enviado para ${city}`;
    case "blog_comment_pending":
      return `Comentario pendiente de moderación en «${post}»`;
    case "blog_comment_approved":
      return `Tu comentario en «${post}» fue aprobado`;
    case "blog_comment_hidden":
      return `Tu comentario en «${post}» fue ocultado`;
    case "blog_staff_changed":
      return ctx.roleLabel
        ? `Ahora eres ${ctx.roleLabel} del blog`
        : "Ya no tienes permisos en el blog";
    case "course_staff_changed":
      return ctx.roleLabel
        ? `Ahora eres ${ctx.roleLabel} en Cursos AMS`
        : "Ya no tienes permisos en Cursos AMS";
    case "course_completed":
      return `¡Completaste «${course}»!`;
    case "course_published":
      return `Nuevo curso: «${course}»`;
    case "equipment_loaned":
      return `Te prestaron equipo: ${equipment}`;
    case "equipment_returned":
      return `Se registró la devolución de equipo: ${equipment}`;
    case "equipment_transferred":
      return `Ahora eres guardián de: ${equipment}`;
    case "equipment_requested":
      return `Solicitud de equipo para ${city}`;
    case "equipment_confirmed":
      return `El delegado confirmó el equipo para ${city}`;
    case "budget_plan_submitted":
      return `Presupuesto enviado para ${city}`;
    case "budget_expense_proposed":
      // Legacy notification type; per-line spend approval was removed.
      return `Actualización de costos en ${city}`;
    case "budget_mid_submitted":
      return `Primer avance de costos enviado — ${city}`;
    case "budget_final_submitted":
      return `Informe final de costos enviado — ${city}`;
    case "budget_stage_approved":
      return `Costos actualizados: ${ctx.statusLabel ?? "aprobado"} — ${city}`;
    case "beta_feature_changed":
      return ctx.roleLabel
        ? `Acceso beta: ${ctx.roleLabel}`
        : "Se revocó un acceso beta de tu cuenta";
    case "staff_course_reminder":
      // Callers pass their own title (course + competition); this is a fallback.
      return `Completa tu curso de staff — ${city}`;
    case "competition_email_send_requested":
      return `Solicitud de envío de correo — ${city}`;
    case "competition_email_send_approved":
      return `Tu solicitud de envío de correo fue aprobada — ${city}`;
    case "competition_email_send_rejected":
      return `Tu solicitud de envío de correo fue rechazada — ${city}`;
  }
}

const STAFF_ROLE_LABELS: Record<string, string> = {
  administrator: "administrador",
  developer: "desarrollador",
  editor: "editor",
  instructor: "instructor",
};

export function formatStaffRoleLabel(role: string) {
  return STAFF_ROLE_LABELS[role];
}

export function hrefForNotification(
  type: NotificationType,
  opts: {
    urls: AppUrls;
    recipientRole: "delegate" | "user" | "editor";
    boardId?: number;
    cardId?: number;
    competitionId?: number;
    dateRequestId?: number;
  },
) {
  const calendar = opts.urls.calendarUrl.replace(/\/$/, "");
  const boards = opts.urls.boardsUrl.replace(/\/$/, "");

  if (
    type === "card_assigned" ||
    type === "card_comment" ||
    type === "card_mention" ||
    type === "card_ready_for_review" ||
    type === "board_member_joined"
  ) {
    const boardPath = `${boards}/boards/${opts.boardId}`;
    if (opts.cardId != null) {
      return `${boardPath}?card=${opts.cardId}`;
    }
    return boardPath;
  }

  if (type === "beta_feature_changed") {
    return boards;
  }

  if (type === "date_requested" && opts.dateRequestId != null) {
    return `${calendar}/panel/solicitudes-fecha/${opts.dateRequestId}`;
  }

  if (
    (type === "date_request_accepted" || type === "date_request_declined") &&
    opts.competitionId != null &&
    opts.recipientRole === "delegate"
  ) {
    return `${calendar}/panel/competencias/${opts.competitionId}`;
  }

  if (type === "date_request_accepted" && opts.competitionId != null) {
    return `${calendar}/mis-competencias`;
  }

  if (
    type === "competition_readiness" ||
    type === "competition_status_changed"
  ) {
    if (opts.recipientRole === "delegate" && opts.competitionId != null) {
      return `${calendar}/panel/competencias/${opts.competitionId}`;
    }
  }

  if (
    type === "budget_plan_submitted" ||
    type === "budget_expense_proposed" || // legacy href
    type === "budget_mid_submitted" ||
    type === "budget_final_submitted"
  ) {
    if (opts.competitionId != null) {
      return `${calendar}/panel/competencias/${opts.competitionId}/costos`;
    }
  }

  if (type === "budget_stage_approved") {
    if (opts.boardId != null) {
      const boardPath = `${boards}/boards/${opts.boardId}`;
      return opts.cardId != null ? `${boardPath}?card=${opts.cardId}` : boardPath;
    }
    if (opts.competitionId != null) {
      return `${calendar}/panel/competencias/${opts.competitionId}/costos`;
    }
  }

  if (
    type === "competition_email_send_approved" ||
    type === "competition_email_send_rejected"
  ) {
    return `${calendar}/mis-competencias/correos`;
  }

  if (opts.recipientRole === "delegate" && opts.competitionId != null) {
    return `${calendar}/panel/competencias/${opts.competitionId}`;
  }

  return `${calendar}/mis-competencias`;
}

export function competitionNotificationRow(opts: {
  recipient: NotificationUser;
  actorId: string;
  type: NotificationType;
  urls: AppUrls;
  competitionId: number;
  city: string;
  statusLabel?: string;
  statusPublic?: string;
  statusInternal?: string;
}): NewNotificationRow {
  return {
    recipientId: opts.recipient.id,
    actorId: opts.actorId,
    type: opts.type,
    title: formatNotificationTitle(opts.type, {
      city: opts.city,
      statusLabel: opts.statusLabel,
    }),
    href: hrefForNotification(opts.type, {
      urls: opts.urls,
      recipientRole: opts.recipient.role,
      competitionId: opts.competitionId,
    }),
    payload: {
      competitionId: opts.competitionId,
      city: opts.city,
      statusLabel: opts.statusLabel,
      statusPublic: opts.statusPublic,
      statusInternal: opts.statusInternal,
    },
  };
}

export function dateRequestNotificationRow(opts: {
  recipient: NotificationUser;
  actorId: string;
  type: NotificationType;
  urls: AppUrls;
  dateRequestId: number;
  city: string;
  competitionId?: number;
  statusLabel?: string;
}): NewNotificationRow {
  return {
    recipientId: opts.recipient.id,
    actorId: opts.actorId,
    type: opts.type,
    title: formatNotificationTitle(opts.type, {
      city: opts.city,
      statusLabel: opts.statusLabel,
    }),
    href: hrefForNotification(opts.type, {
      urls: opts.urls,
      recipientRole: opts.recipient.role,
      dateRequestId: opts.dateRequestId,
      competitionId: opts.competitionId,
    }),
    payload: {
      dateRequestId: opts.dateRequestId,
      competitionId: opts.competitionId,
      city: opts.city,
      statusLabel: opts.statusLabel,
    },
  };
}

/** Delegates land on web admin inventory; borrowers without the role see loans in mis-competencias. */
export function equipmentNotificationRow(opts: {
  recipient: NotificationUser;
  actorId: string;
  type: Extract<
    NotificationType,
    "equipment_loaned" | "equipment_returned" | "equipment_transferred"
  >;
  calendarUrl: string;
  webUrl: string;
  equipmentLabel: string;
  loanId?: number;
  sku?: string;
}): NewNotificationRow {
  const calendar = opts.calendarUrl.replace(/\/$/, "");
  const web = opts.webUrl.replace(/\/$/, "");
  let href = `${calendar}/mis-competencias`;
  if (opts.recipient.role === "delegate") {
    if (opts.loanId != null) {
      href = `${web}/admin/equipo/prestamos/${opts.loanId}`;
    } else if (opts.sku) {
      href = `${web}/admin/equipo/${encodeURIComponent(opts.sku)}`;
    } else {
      href = `${web}/admin/equipo`;
    }
  }
  return {
    recipientId: opts.recipient.id,
    actorId: opts.actorId,
    type: opts.type,
    title: formatNotificationTitle(opts.type, {
      equipmentLabel: opts.equipmentLabel,
    }),
    href,
    payload: { loanId: opts.loanId, sku: opts.sku },
  };
}

/** Sent to the competition's delegates when organizers submit the equipment request. */
export function equipmentRequestNotificationRow(opts: {
  recipient: NotificationUser;
  actorId: string;
  calendarUrl: string;
  competitionId: number;
  requestId: number;
  city: string;
}): NewNotificationRow {
  const calendar = opts.calendarUrl.replace(/\/$/, "");
  return {
    recipientId: opts.recipient.id,
    actorId: opts.actorId,
    type: "equipment_requested",
    title: formatNotificationTitle("equipment_requested", { city: opts.city }),
    href: `${calendar}/panel/competencias/${opts.competitionId}`,
    payload: {
      competitionId: opts.competitionId,
      requestId: opts.requestId,
      city: opts.city,
    },
  };
}

/** Sent to the organizers when a delegate confirms the equipment; opens the board card when there is one. */
export function equipmentConfirmedNotificationRow(opts: {
  recipient: NotificationUser;
  actorId: string;
  urls: AppUrls;
  competitionId: number;
  requestId: number;
  city: string;
  boardId?: number;
  cardId?: number;
}): NewNotificationRow {
  const boards = opts.urls.boardsUrl.replace(/\/$/, "");
  const calendar = opts.urls.calendarUrl.replace(/\/$/, "");
  let href = `${calendar}/mis-competencias`;
  if (opts.boardId != null) {
    href = `${boards}/boards/${opts.boardId}`;
    if (opts.cardId != null) href += `?card=${opts.cardId}`;
  }
  return {
    recipientId: opts.recipient.id,
    actorId: opts.actorId,
    type: "equipment_confirmed",
    title: formatNotificationTitle("equipment_confirmed", { city: opts.city }),
    href,
    payload: {
      competitionId: opts.competitionId,
      requestId: opts.requestId,
      city: opts.city,
      boardId: opts.boardId,
      cardId: opts.cardId,
    },
  };
}

export function budgetSubmittedNotificationRow(opts: {
  recipient: NotificationUser;
  actorId: string;
  calendarUrl: string;
  competitionId: number;
  budgetId: number;
  city: string;
  type:
    | "budget_plan_submitted"
    | "budget_mid_submitted"
    | "budget_final_submitted";
}): NewNotificationRow {
  const calendar = opts.calendarUrl.replace(/\/$/, "");
  return {
    recipientId: opts.recipient.id,
    actorId: opts.actorId,
    type: opts.type,
    title: formatNotificationTitle(opts.type, { city: opts.city }),
    href: `${calendar}/panel/competencias/${opts.competitionId}/costos`,
    payload: {
      competitionId: opts.competitionId,
      budgetId: opts.budgetId,
      city: opts.city,
    },
  };
}

export function budgetStageApprovedNotificationRow(opts: {
  recipient: NotificationUser;
  actorId: string;
  urls: AppUrls;
  competitionId: number;
  budgetId: number;
  city: string;
  statusLabel: string;
  budgetStage: string;
  boardId?: number;
  cardId?: number;
}): NewNotificationRow {
  const boards = opts.urls.boardsUrl.replace(/\/$/, "");
  const calendar = opts.urls.calendarUrl.replace(/\/$/, "");
  let href = `${calendar}/mis-competencias`;
  if (opts.boardId != null) {
    href = `${boards}/boards/${opts.boardId}`;
    if (opts.cardId != null) href += `?card=${opts.cardId}`;
  }
  return {
    recipientId: opts.recipient.id,
    actorId: opts.actorId,
    type: "budget_stage_approved",
    title: formatNotificationTitle("budget_stage_approved", {
      city: opts.city,
      statusLabel: opts.statusLabel,
    }),
    href,
    payload: {
      competitionId: opts.competitionId,
      budgetId: opts.budgetId,
      city: opts.city,
      budgetStage: opts.budgetStage,
      statusLabel: opts.statusLabel,
      boardId: opts.boardId,
      cardId: opts.cardId,
    },
  };
}

export async function insertNotifications(
  dbOrTx: DbOrTx,
  rows: NewNotificationRow[],
) {
  const seen = new Set<string>();
  const filtered: NewNotificationRow[] = [];

  for (const row of rows) {
    if (row.actorId && row.recipientId === row.actorId) continue;
    if (seen.has(row.recipientId)) continue;
    seen.add(row.recipientId);
    filtered.push(row);
  }

  if (filtered.length === 0) return;

  await dbOrTx.insert(notifications).values(filtered);
}

export async function notifyAllUsers(
  dbOrTx: Pick<typeof db, "execute">,
  row: Omit<NewNotificationRow, "recipientId">,
) {
  const actorId = row.actorId ?? null;
  const payload = row.payload ? JSON.stringify(row.payload) : null;

  await dbOrTx.execute(sql`
    insert into ${notifications} (recipient_id, actor_id, type, title, href, payload)
    select ${user.id}, ${actorId}, ${row.type}::notification_type, ${row.title}, ${row.href}, ${payload}::jsonb
    from ${user}
    where ${actorId}::text is null or ${user.id} <> ${actorId}
  `);
}

export async function userIdsByWcaIds(
  dbOrTx: DbOrTx,
  wcaIds: string[],
): Promise<Map<string, NotificationUser>> {
  const unique = [...new Set(wcaIds.filter(Boolean))];
  const map = new Map<string, NotificationUser>();
  if (unique.length === 0) return map;

  const rows = await dbOrTx
    .select({
      id: user.id,
      role: user.role,
      wcaId: user.wcaId,
    })
    .from(user)
    .where(inArray(user.wcaId, unique));

  for (const row of rows) {
    if (!row.wcaId) continue;
    map.set(row.wcaId, {
      id: row.id,
      role: row.role,
      wcaId: row.wcaId,
    });
  }

  return map;
}

export async function notificationUsersByIds(
  dbOrTx: DbOrTx,
  userIds: string[],
): Promise<Map<string, NotificationUser>> {
  const unique = [...new Set(userIds.filter(Boolean))];
  const map = new Map<string, NotificationUser>();
  if (unique.length === 0) return map;

  const rows = await dbOrTx
    .select({
      id: user.id,
      role: user.role,
      wcaId: user.wcaId,
    })
    .from(user)
    .where(inArray(user.id, unique));

  for (const row of rows) {
    map.set(row.id, row);
  }

  return map;
}

export async function competitionTeamUsers(
  dbOrTx: DbOrTx,
  competitionId: number,
): Promise<NotificationUser[]> {
  const delegates = await dbOrTx
    .select({
      id: user.id,
      role: user.role,
      wcaId: user.wcaId,
    })
    .from(competitionDelegates)
    .innerJoin(user, eq(user.wcaId, competitionDelegates.delegateWcaId))
    .where(
      and(
        eq(competitionDelegates.competitionId, competitionId),
        eq(competitionDelegates.status, "accepted"),
      ),
    );

  const organizers = await dbOrTx
    .select({
      id: user.id,
      role: user.role,
      wcaId: user.wcaId,
    })
    .from(competitionOrganizers)
    .innerJoin(user, eq(user.id, competitionOrganizers.organizerUserId))
    .where(eq(competitionOrganizers.competitionId, competitionId));

  const byId = new Map<string, NotificationUser>();
  for (const row of organizers) {
    byId.set(row.id, row);
  }
  for (const row of delegates) {
    byId.set(row.id, row);
  }
  return [...byId.values()];
}

export type BoardTeamUser = NotificationUser & {
  name: string;
  email: string | null;
  image: string | null;
};

export async function allDelegateUsers(
  dbOrTx: DbOrTx,
): Promise<BoardTeamUser[]> {
  return dbOrTx
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      image: user.image,
      role: user.role,
      wcaId: user.wcaId,
    })
    .from(user)
    .where(eq(user.role, "delegate"))
    .orderBy(user.name);
}

export async function boardTeamUsers(
  dbOrTx: DbOrTx,
  boardId: number,
): Promise<BoardTeamUser[]> {
  const board = await dbOrTx.query.boards.findFirst({
    where: eq(boards.id, boardId),
    columns: { name: true, isTemplate: true, competitionId: true },
  });
  if (!board) return [];
  if (isDelegatesBoard(board)) return allDelegateUsers(dbOrTx);

  const byId = new Map<string, BoardTeamUser>();

  if (board.competitionId) {
    const team = await competitionTeamUsers(dbOrTx, board.competitionId);
    const userIds = team.map((member) => member.id);
    if (userIds.length > 0) {
      const profiles = await dbOrTx
        .select({
          id: user.id,
          name: user.name,
          email: user.email,
          image: user.image,
          role: user.role,
          wcaId: user.wcaId,
        })
        .from(user)
        .where(inArray(user.id, userIds));

      for (const profile of profiles) {
        byId.set(profile.id, profile);
      }
    }
  }

  const members = await dbOrTx
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      image: user.image,
      role: user.role,
      wcaId: user.wcaId,
    })
    .from(boardMembers)
    .innerJoin(user, eq(user.id, boardMembers.userId))
    .where(eq(boardMembers.boardId, boardId));

  for (const member of members) {
    if (!byId.has(member.id)) {
      byId.set(member.id, member);
    }
  }

  return [...byId.values()];
}

export async function competitionDelegatesOnly(
  dbOrTx: DbOrTx,
  competitionId: number,
): Promise<BoardTeamUser[]> {
  const rows = await dbOrTx
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      image: user.image,
      role: user.role,
      wcaId: user.wcaId,
    })
    .from(competitionDelegates)
    .innerJoin(user, eq(user.wcaId, competitionDelegates.delegateWcaId))
    .where(
      and(
        eq(competitionDelegates.competitionId, competitionId),
        eq(competitionDelegates.status, "accepted"),
      ),
    );

  return rows;
}

export async function competitionOrganizersOnly(
  dbOrTx: DbOrTx,
  competitionId: number,
): Promise<BoardTeamUser[]> {
  const rows = await dbOrTx
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      image: user.image,
      role: user.role,
      wcaId: user.wcaId,
    })
    .from(competitionOrganizers)
    .innerJoin(user, eq(user.id, competitionOrganizers.organizerUserId))
    .where(eq(competitionOrganizers.competitionId, competitionId));

  return rows;
}

export async function boardTeamByRole(dbOrTx: DbOrTx, boardId: number) {
  const all = await boardTeamUsers(dbOrTx, boardId);
  const board = await dbOrTx.query.boards.findFirst({
    where: eq(boards.id, boardId),
    columns: { name: true, isTemplate: true, competitionId: true },
  });

  let organizers: BoardTeamUser[] = [];
  let delegates: BoardTeamUser[] = [];

  if (board && isDelegatesBoard(board)) {
    delegates = all;
  } else if (board?.competitionId) {
    [organizers, delegates] = await Promise.all([
      competitionOrganizersOnly(dbOrTx, board.competitionId),
      competitionDelegatesOnly(dbOrTx, board.competitionId),
    ]);
  }

  const toMentionMember = (member: BoardTeamUser) => ({
    userId: member.id,
    wcaId: member.wcaId,
    name: member.name,
  });

  return {
    all: all.map(toMentionMember),
    organizers: organizers.map(toMentionMember),
    delegates: delegates.map(toMentionMember),
  };
}

export async function isCompetitionOrganizer(
  dbOrTx: DbOrTx,
  competitionId: number,
  userId: string,
) {
  const row = await dbOrTx.query.competitionOrganizers.findFirst({
    where: and(
      eq(competitionOrganizers.competitionId, competitionId),
      eq(competitionOrganizers.organizerUserId, userId),
    ),
    columns: { organizerUserId: true },
  });
  return Boolean(row);
}

export async function isAcceptedCompetitionDelegate(
  dbOrTx: DbOrTx,
  competitionId: number,
  wcaId: string | null | undefined,
) {
  if (!wcaId) return false;
  const row = await dbOrTx.query.competitionDelegates.findFirst({
    where: and(
      eq(competitionDelegates.competitionId, competitionId),
      eq(competitionDelegates.delegateWcaId, wcaId),
      eq(competitionDelegates.status, "accepted"),
    ),
    columns: { delegateWcaId: true },
  });
  return Boolean(row);
}

export async function hasRecentNotificationForKind(
  dbOrTx: DbOrTx,
  input: {
    type: NotificationType;
    competitionId: number;
    suggestionKind: string;
    withinHours?: number;
  },
) {
  const since = new Date(
    Date.now() - (input.withinHours ?? 24) * 60 * 60 * 1000,
  );
  const rows = await dbOrTx.query.notifications.findMany({
    where: and(
      eq(notifications.type, input.type),
      gte(notifications.createdAt, since),
      isNull(notifications.readAt),
    ),
    columns: { payload: true },
    limit: 100,
  });

  return rows.some(
    (row) =>
      row.payload?.competitionId === input.competitionId &&
      row.payload?.suggestionKind === input.suggestionKind,
  );
}

export type InboxNotification = {
  id: number;
  title: string;
  href: string;
  readAt: string | null;
  createdAt: string;
  actorName: string | null;
  actorImage: string | null;
};

export async function listNotificationsForUser(
  userId: string,
  limit = 20,
): Promise<InboxNotification[]> {
  const rows = await db.query.notifications.findMany({
    where: eq(notifications.recipientId, userId),
    orderBy: desc(notifications.createdAt),
    limit,
    with: {
      actor: {
        columns: { name: true, image: true },
      },
    },
  });

  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    href: row.href,
    readAt: row.readAt ? row.readAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    actorName: row.actor?.name ?? null,
    actorImage: row.actor?.image ?? null,
  }));
}

export async function countUnreadNotifications(userId: string) {
  const [row] = await db
    .select({ value: count() })
    .from(notifications)
    .where(
      and(eq(notifications.recipientId, userId), isNull(notifications.readAt)),
    );

  return row?.value ?? 0;
}

export type NotificationApp =
  | "boards"
  | "calendar"
  | "blog"
  | "courses"
  | "web";

/** Maps each notification type to the app that owns its primary destination. */
export const NOTIFICATION_APP_BY_TYPE: Record<
  NotificationType,
  NotificationApp
> = {
  card_assigned: "boards",
  card_comment: "boards",
  card_mention: "boards",
  card_ready_for_review: "boards",
  board_member_joined: "boards",
  equipment_confirmed: "boards",
  budget_stage_approved: "boards",
  beta_feature_changed: "boards",
  delegate_added: "calendar",
  delegate_removed: "calendar",
  organizer_added: "calendar",
  organizer_removed: "calendar",
  competition_status_changed: "calendar",
  competition_readiness: "calendar",
  date_requested: "calendar",
  date_request_accepted: "calendar",
  date_request_declined: "calendar",
  ultimatum_sent: "calendar",
  equipment_requested: "calendar",
  budget_plan_submitted: "calendar",
  budget_expense_proposed: "calendar",
  budget_mid_submitted: "calendar",
  budget_final_submitted: "calendar",
  blog_comment_pending: "blog",
  blog_comment_approved: "blog",
  blog_comment_hidden: "blog",
  blog_staff_changed: "blog",
  course_staff_changed: "courses",
  course_completed: "courses",
  course_published: "courses",
  staff_course_reminder: "courses",
  competition_email_send_requested: "boards",
  competition_email_send_approved: "calendar",
  competition_email_send_rejected: "calendar",
  equipment_loaned: "web",
  equipment_returned: "web",
  equipment_transferred: "web",
};

export type UnreadByApp = Record<NotificationApp, number>;

export function emptyUnreadByApp(): UnreadByApp {
  return {
    boards: 0,
    calendar: 0,
    blog: 0,
    courses: 0,
    web: 0,
  };
}

export async function countUnreadNotificationsByApp(
  userId: string,
): Promise<UnreadByApp> {
  const rows = await db
    .select({
      type: notifications.type,
      value: count(),
    })
    .from(notifications)
    .where(
      and(eq(notifications.recipientId, userId), isNull(notifications.readAt)),
    )
    .groupBy(notifications.type);

  const result = emptyUnreadByApp();
  for (const row of rows) {
    const app = NOTIFICATION_APP_BY_TYPE[row.type];
    result[app] += Number(row.value);
  }
  return result;
}

export async function countUnreadNotificationsByCard(
  userId: string,
  boardId: number,
): Promise<Record<number, number>> {
  const cardIdExpr = sql<number>`(${notifications.payload}->>'cardId')::int`;
  const rows = await db
    .select({
      cardId: cardIdExpr,
      value: count(),
    })
    .from(notifications)
    .where(
      and(
        eq(notifications.recipientId, userId),
        isNull(notifications.readAt),
        sql`(${notifications.payload}->>'boardId')::int = ${boardId}`,
        sql`${notifications.payload}->>'cardId' is not null`,
      ),
    )
    .groupBy(cardIdExpr);

  const result: Record<number, number> = {};
  for (const row of rows) {
    if (row.cardId != null) {
      result[row.cardId] = Number(row.value);
    }
  }
  return result;
}

export async function countUnreadNotificationsByBoard(
  userId: string,
): Promise<Record<number, number>> {
  const boardIdExpr = sql<number>`(${notifications.payload}->>'boardId')::int`;
  const rows = await db
    .select({
      boardId: boardIdExpr,
      value: count(),
    })
    .from(notifications)
    .where(
      and(
        eq(notifications.recipientId, userId),
        isNull(notifications.readAt),
        sql`${notifications.payload}->>'boardId' is not null`,
      ),
    )
    .groupBy(boardIdExpr);

  const result: Record<number, number> = {};
  for (const row of rows) {
    if (row.boardId != null) {
      result[row.boardId] = Number(row.value);
    }
  }
  return result;
}

export async function markNotificationRead(userId: string, id: number) {
  await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(
      and(
        eq(notifications.id, id),
        eq(notifications.recipientId, userId),
        isNull(notifications.readAt),
      ),
    );
}

export async function markCardNotificationsRead(
  userId: string,
  cardId: number,
) {
  await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(
      and(
        eq(notifications.recipientId, userId),
        isNull(notifications.readAt),
        sql`(${notifications.payload}->>'cardId')::int = ${cardId}`,
      ),
    );
}

export async function markAllNotificationsRead(userId: string) {
  await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(
      and(eq(notifications.recipientId, userId), isNull(notifications.readAt)),
    );
}

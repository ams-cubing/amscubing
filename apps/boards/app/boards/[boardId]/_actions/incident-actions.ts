"use server";

import { and, asc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { db } from "@workspace/db";
import { recordCardActivity } from "@workspace/db/card-activity";
import { INCIDENT_ATTEMPTS } from "@workspace/db/competition-incident-labels";
import {
  addCompetitionIncident,
  CompetitionIncidentError,
  listCompetitionIncidents,
  removeCompetitionIncident,
  updateCompetitionIncident,
  type CompetitionIncidentEntry,
} from "@workspace/db/competition-incidents";
import { consumeRateLimit } from "@workspace/db/rate-limit";
import {
  boards,
  competitionDelegates,
  competitions,
  user,
} from "@workspace/db/schema";
import { log } from "@workspace/server/log";

import { canAccessBoard } from "@/lib/boards";
import { requireSessionOrUnauthorized } from "@/lib/session";
import { wcaCompetitionIdFromUrl } from "@/lib/wca-authenticated-wcif";
import {
  fetchPublicWcifForIncidents,
  incidentOptionsFromWcif,
  type IncidentCompetitorOption,
  type IncidentEventOption,
} from "@/lib/wca-incident-options";

import {
  assertCardOnBoard,
  requireBoardAccess,
  touchBoardUpdatedAt,
} from "../_lib/board-access";
import {
  boardHasToolsBeta,
  boardsToolsBetaDenial,
} from "../_lib/boards-tools-beta";
import { isResultsEntryCard } from "../_lib/results-entry-card";

export type IncidentDelegateOption = { userId: string; name: string };

export type IncidentsCardData = {
  sheetUrl: string | null;
  /** False on boards without `boards_tools_beta`: only the sheet link shows. */
  toolsEnabled: boolean;
  incidents: CompetitionIncidentEntry[];
  competitors: IncidentCompetitorOption[];
  events: IncidentEventOption[];
  delegates: IncidentDelegateOption[];
  /** False when there is no WCA URL or the public WCIF could not be read. */
  wcifLoaded: boolean;
};

export type IncidentsCardResult =
  | { ok: true; data: IncidentsCardData | null }
  | { ok: false; message: string };

export type IncidentsMutationResult =
  | { ok: true; message: string; incidents: CompetitionIncidentEntry[] }
  | { ok: false; message: string };

async function incidentsCardCompetitionId(boardId: number, cardId: number) {
  const card = await assertCardOnBoard(boardId, cardId);
  if (!isResultsEntryCard(card.title)) {
    throw new Error("Esta tarjeta no maneja incidencias");
  }
  const board = await db.query.boards.findFirst({
    where: eq(boards.id, boardId),
    columns: { competitionId: true },
  });
  return board?.competitionId ?? null;
}

async function loadAssignedDelegates(
  competitionId: number,
): Promise<IncidentDelegateOption[]> {
  const rows = await db
    .select({ userId: user.id, name: user.name })
    .from(competitionDelegates)
    .innerJoin(user, eq(user.wcaId, competitionDelegates.delegateWcaId))
    .where(
      and(
        eq(competitionDelegates.competitionId, competitionId),
        eq(competitionDelegates.status, "accepted"),
      ),
    )
    .orderBy(asc(user.name));
  return rows.map((row) => ({ userId: row.userId, name: row.name }));
}

/** Read-only: also works on archived boards. */
export async function loadIncidentsCard(input: {
  boardId: number;
  cardId: number;
}): Promise<IncidentsCardResult> {
  const session = await requireSessionOrUnauthorized();
  if (!(await canAccessBoard(session.user, input.boardId))) {
    return { ok: false, message: "No tienes acceso a este tablero" };
  }
  const competitionId = await incidentsCardCompetitionId(
    input.boardId,
    input.cardId,
  );
  if (!competitionId) return { ok: true, data: null };

  const competition = await db.query.competitions.findFirst({
    where: eq(competitions.id, competitionId),
    columns: { incidentsSheetUrl: true, wcaCompetitionUrl: true },
  });
  const toolsEnabled = await boardHasToolsBeta(input.boardId);
  const empty: IncidentsCardData = {
    sheetUrl: competition?.incidentsSheetUrl ?? null,
    toolsEnabled,
    incidents: [],
    competitors: [],
    events: [],
    delegates: [],
    wcifLoaded: false,
  };
  if (!toolsEnabled) return { ok: true, data: empty };

  const wcaId = wcaCompetitionIdFromUrl(competition?.wcaCompetitionUrl);
  const [incidents, delegates, wcif] = await Promise.all([
    listCompetitionIncidents(db, competitionId),
    loadAssignedDelegates(competitionId),
    wcaId ? fetchPublicWcifForIncidents(wcaId) : Promise.resolve(null),
  ]);
  const options = incidentOptionsFromWcif(wcif);

  return {
    ok: true,
    data: {
      ...empty,
      incidents,
      delegates,
      competitors: options.competitors,
      events: options.events,
      wcifLoaded: wcif != null,
    },
  };
}

const cardSchema = z.object({
  boardId: z.number().int().positive(),
  cardId: z.number().int().positive(),
});

const saveSchema = cardSchema.extend({
  incidentId: z.number().int().positive().optional(),
  eventId: z.string().max(20),
  roundNumber: z.number().int(),
  attempt: z.enum(INCIDENT_ATTEMPTS),
  registrantId: z.number().int().nullable().optional(),
  competitorName: z.string().max(200),
  wcaId: z.string().max(20).nullable().optional(),
  notes: z.string().max(2000).optional(),
  delegateUserId: z.string().max(100).nullable().optional(),
});

const removeSchema = cardSchema.extend({
  incidentId: z.number().int().positive(),
});

const sheetUrlSchema = cardSchema.extend({
  url: z
    .string()
    .max(2000)
    .transform((value) => value.trim() || null)
    .refine(
      (value) => value == null || /^https?:\/\//i.test(value),
      "Usa un enlace http(s)",
    ),
});

async function prepareMutation(
  boardId: number,
  cardId: number,
  options: { requireTools: boolean },
) {
  const actor = await requireBoardAccess(boardId);
  if (options.requireTools) {
    const betaDenied = await boardsToolsBetaDenial(boardId);
    if (betaDenied) return { ok: false as const, message: betaDenied };
  }
  const competitionId = await incidentsCardCompetitionId(boardId, cardId);
  if (!competitionId) {
    return {
      ok: false as const,
      message: "Este tablero no está ligado a una competencia",
    };
  }
  const { allowed } = await consumeRateLimit({
    key: `boards:incident:user:${actor.id}`,
    windowMs: 10 * 60 * 1000,
    max: 200,
  });
  if (!allowed) {
    return {
      ok: false as const,
      message: "Espera unos minutos antes de seguir editando las incidencias",
    };
  }
  return { ok: true as const, actor, competitionId };
}

export async function saveIncidentFromCard(
  raw: z.input<typeof saveSchema>,
): Promise<IncidentsMutationResult> {
  const parsed = saveSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, message: "Revisa los datos de la incidencia" };
  }
  const input = parsed.data;
  const prepared = await prepareMutation(input.boardId, input.cardId, {
    requireTools: true,
  });
  if (!prepared.ok) return prepared;
  const { actor, competitionId } = prepared;

  if (input.delegateUserId) {
    const delegates = await loadAssignedDelegates(competitionId);
    const assigned = delegates.some(
      (delegate) => delegate.userId === input.delegateUserId,
    );
    if (!assigned) {
      const existing = input.incidentId
        ? (await listCompetitionIncidents(db, competitionId)).find(
            (incident) => incident.id === input.incidentId,
          )
        : undefined;
      if (existing?.delegateUserId !== input.delegateUserId) {
        return {
          ok: false,
          message: "Elige a un delegado asignado a esta competencia",
        };
      }
    }
  }

  const incident = {
    eventId: input.eventId,
    roundNumber: input.roundNumber,
    attempt: input.attempt,
    registrantId: input.registrantId ?? null,
    competitorName: input.competitorName,
    wcaId: input.wcaId ?? null,
    notes: input.notes ?? "",
    delegateUserId: input.delegateUserId ?? null,
  };
  try {
    if (input.incidentId) {
      await updateCompetitionIncident(db, {
        competitionId,
        incidentId: input.incidentId,
        incident,
      });
    } else {
      await addCompetitionIncident(db, {
        competitionId,
        actorId: actor.id,
        incident,
      });
    }
  } catch (error) {
    if (error instanceof CompetitionIncidentError) {
      return { ok: false, message: error.message };
    }
    throw error;
  }

  await recordCardActivity(db, {
    cardId: input.cardId,
    actorId: actor.id,
    action: "card_updated",
    details: {
      tool: "incidents",
      summary: input.incidentId
        ? `actualizó la incidencia de ${input.competitorName.trim()}`
        : `registró una incidencia de ${input.competitorName.trim()}`,
    },
  });

  log.info(
    input.incidentId ? "boards.incident.updated" : "boards.incident.added",
    {
      boardId: input.boardId,
      competitionId,
      incidentId: input.incidentId,
      actorId: actor.id,
    },
  );

  await touchBoardUpdatedAt(input.boardId);
  revalidatePath(`/boards/${input.boardId}`);

  return {
    ok: true,
    message: input.incidentId ? "Incidencia actualizada" : "Incidencia agregada",
    incidents: await listCompetitionIncidents(db, competitionId),
  };
}

export async function removeIncidentFromCard(
  raw: z.input<typeof removeSchema>,
): Promise<IncidentsMutationResult> {
  const parsed = removeSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, message: "Solicitud inválida" };
  }
  const input = parsed.data;
  const prepared = await prepareMutation(input.boardId, input.cardId, {
    requireTools: true,
  });
  if (!prepared.ok) return prepared;
  const { actor, competitionId } = prepared;

  try {
    await removeCompetitionIncident(db, {
      competitionId,
      incidentId: input.incidentId,
    });
  } catch (error) {
    if (error instanceof CompetitionIncidentError) {
      return { ok: false, message: error.message };
    }
    throw error;
  }

  await recordCardActivity(db, {
    cardId: input.cardId,
    actorId: actor.id,
    action: "card_updated",
    details: {
      tool: "incidents",
      summary: "eliminó una incidencia",
    },
  });

  log.info("boards.incident.removed", {
    boardId: input.boardId,
    competitionId,
    incidentId: input.incidentId,
    actorId: actor.id,
  });

  await touchBoardUpdatedAt(input.boardId);
  revalidatePath(`/boards/${input.boardId}`);

  return {
    ok: true,
    message: "Incidencia eliminada",
    incidents: await listCompetitionIncidents(db, competitionId),
  };
}

export async function saveIncidentsSheetUrl(
  raw: z.input<typeof sheetUrlSchema>,
): Promise<{ ok: true; message: string; url: string | null } | {
  ok: false;
  message: string;
}> {
  const parsed = sheetUrlSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Revisa el enlace",
    };
  }
  const input = parsed.data;
  const prepared = await prepareMutation(input.boardId, input.cardId, {
    requireTools: false,
  });
  if (!prepared.ok) return prepared;
  const { actor, competitionId } = prepared;

  await db
    .update(competitions)
    .set({ incidentsSheetUrl: input.url, updatedAt: new Date() })
    .where(eq(competitions.id, competitionId));

  await recordCardActivity(db, {
    cardId: input.cardId,
    actorId: actor.id,
    action: "card_updated",
    details: {
      tool: "incidents",
      summary: input.url
        ? "guardó el enlace de la hoja de incidencias"
        : "eliminó el enlace de la hoja de incidencias",
    },
  });

  log.info("boards.incident.sheet_url_saved", {
    boardId: input.boardId,
    competitionId,
    actorId: actor.id,
    cleared: input.url == null,
  });

  await touchBoardUpdatedAt(input.boardId);
  revalidatePath(`/boards/${input.boardId}`);
  return {
    ok: true,
    message: input.url ? "Enlace guardado" : "Enlace eliminado",
    url: input.url,
  };
}

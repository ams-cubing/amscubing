"use server";

import { and, asc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { db } from "@workspace/db";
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
import { competitionDelegates, competitions, user } from "@workspace/db/schema";
import { log } from "@workspace/server/log";

import { requireDelegate } from "@/lib/session";

export type CalendarIncidentDelegateOption = { userId: string; name: string };

export type CalendarIncidentsMutationResult =
  | { ok: true; message: string; incidents: CompetitionIncidentEntry[] }
  | { ok: false; message: string };

const saveSchema = z.object({
  competitionId: z.number().int().positive(),
  incidentId: z.number().int().positive().optional(),
  eventId: z.string().trim().min(1).max(32),
  roundNumber: z.number().int().min(1).max(4),
  attempt: z.enum(INCIDENT_ATTEMPTS),
  registrantId: z.number().int().positive().nullable().optional(),
  competitorName: z.string().trim().min(1).max(200),
  wcaId: z
    .string()
    .trim()
    .max(16)
    .nullable()
    .optional()
    .transform((value) => (value ? value.toUpperCase() : null)),
  notes: z.string().max(4000).optional(),
  delegateUserId: z
    .string()
    .trim()
    .nullable()
    .optional()
    .transform((value) => value || null),
});

const removeSchema = z.object({
  competitionId: z.number().int().positive(),
  incidentId: z.number().int().positive(),
});

const sheetUrlSchema = z.object({
  competitionId: z.number().int().positive(),
  url: z
    .string()
    .max(2000)
    .transform((value) => value.trim() || null)
    .refine(
      (value) => value == null || /^https?:\/\//i.test(value),
      "Usa un enlace http(s)",
    ),
});

async function loadAssignedDelegates(
  competitionId: number,
): Promise<CalendarIncidentDelegateOption[]> {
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

async function prepareDelegateMutation(competitionId: number) {
  const auth = await requireDelegate();
  if (!auth.ok) {
    return { ok: false as const, message: "Solo delegados pueden editar incidencias" };
  }
  const actor = auth.session.user;
  const competition = await db.query.competitions.findFirst({
    where: eq(competitions.id, competitionId),
    columns: { id: true },
  });
  if (!competition) {
    return { ok: false as const, message: "Competencia no encontrada" };
  }
  const { allowed } = await consumeRateLimit({
    key: `calendar:incident:user:${actor.id}`,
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

export async function saveIncidentFromCalendar(
  raw: z.input<typeof saveSchema>,
): Promise<CalendarIncidentsMutationResult> {
  const parsed = saveSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, message: "Revisa los datos de la incidencia" };
  }
  const input = parsed.data;
  const prepared = await prepareDelegateMutation(input.competitionId);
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

  log.info(
    input.incidentId ? "calendar.incident.updated" : "calendar.incident.added",
    {
      competitionId,
      incidentId: input.incidentId,
      actorId: actor.id,
    },
  );

  revalidatePath(`/panel/competencias/${competitionId}`);
  revalidatePath(`/panel/competencias/${competitionId}/incidencias`);

  return {
    ok: true,
    message: input.incidentId ? "Incidencia actualizada" : "Incidencia agregada",
    incidents: await listCompetitionIncidents(db, competitionId),
  };
}

export async function removeIncidentFromCalendar(
  raw: z.input<typeof removeSchema>,
): Promise<CalendarIncidentsMutationResult> {
  const parsed = removeSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, message: "Solicitud inválida" };
  }
  const input = parsed.data;
  const prepared = await prepareDelegateMutation(input.competitionId);
  if (!prepared.ok) return prepared;
  const { actor, competitionId } = prepared;

  await removeCompetitionIncident(db, {
    competitionId,
    incidentId: input.incidentId,
  });

  log.info("calendar.incident.removed", {
    competitionId,
    incidentId: input.incidentId,
    actorId: actor.id,
  });

  revalidatePath(`/panel/competencias/${competitionId}`);
  revalidatePath(`/panel/competencias/${competitionId}/incidencias`);

  return {
    ok: true,
    message: "Incidencia eliminada",
    incidents: await listCompetitionIncidents(db, competitionId),
  };
}

export async function saveIncidentsSheetUrlFromCalendar(
  raw: z.input<typeof sheetUrlSchema>,
): Promise<
  | { ok: true; message: string; url: string | null }
  | { ok: false; message: string }
> {
  const parsed = sheetUrlSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Enlace inválido",
    };
  }
  const input = parsed.data;
  const prepared = await prepareDelegateMutation(input.competitionId);
  if (!prepared.ok) return prepared;
  const { actor, competitionId } = prepared;

  await db
    .update(competitions)
    .set({ incidentsSheetUrl: input.url })
    .where(eq(competitions.id, competitionId));

  log.info("calendar.incident.sheet_url_updated", {
    competitionId,
    hasUrl: input.url != null,
    actorId: actor.id,
  });

  revalidatePath(`/panel/competencias/${competitionId}`);
  revalidatePath(`/panel/competencias/${competitionId}/incidencias`);

  return {
    ok: true,
    message: input.url
      ? "Enlace de respaldo guardado"
      : "Enlace de respaldo eliminado",
    url: input.url,
  };
}

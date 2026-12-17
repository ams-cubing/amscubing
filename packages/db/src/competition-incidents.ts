import { and, asc, eq, sql } from "drizzle-orm";

import {
  isIncidentAttempt,
  MAX_INCIDENT_ROUNDS,
  type IncidentAttempt,
} from "./competition-incident-labels";
import type { db } from "./index";
import { competitionScorecardIncidents, user } from "./schema";

export const MAX_COMPETITION_INCIDENTS = 500;

const WCA_ID_RE = /^\d{4}[A-Z]{4}\d{2}$/;
const EVENT_ID_RE = /^[a-z0-9]{2,12}$/;

export class CompetitionIncidentError extends Error {}

type DbOrTx = Pick<typeof db, "select" | "insert" | "update" | "delete">;

export type IncidentInput = {
  eventId: string;
  roundNumber: number;
  attempt: string;
  registrantId?: number | null;
  competitorName: string;
  wcaId?: string | null;
  notes?: string | null;
  delegateUserId?: string | null;
};

export type NormalizedIncident = {
  eventId: string;
  roundNumber: number;
  attempt: IncidentAttempt;
  registrantId: number | null;
  competitorName: string;
  wcaId: string | null;
  notes: string;
  delegateUserId: string | null;
};

export type CompetitionIncidentEntry = NormalizedIncident & {
  id: number;
  position: number;
  delegateName: string | null;
};

export function normalizeIncidentInput(
  input: IncidentInput,
): NormalizedIncident {
  const eventId = input.eventId.trim();
  if (!EVENT_ID_RE.test(eventId)) {
    throw new CompetitionIncidentError("Elige la categoría");
  }
  if (
    !Number.isInteger(input.roundNumber) ||
    input.roundNumber < 1 ||
    input.roundNumber > MAX_INCIDENT_ROUNDS
  ) {
    throw new CompetitionIncidentError("Elige la ronda");
  }
  if (!isIncidentAttempt(input.attempt)) {
    throw new CompetitionIncidentError("Elige el intento");
  }
  const competitorName = input.competitorName.trim().replace(/\s+/g, " ");
  if (!competitorName) {
    throw new CompetitionIncidentError("Elige al competidor");
  }
  if (competitorName.length > 200) {
    throw new CompetitionIncidentError("El nombre es demasiado largo");
  }
  const wcaId = input.wcaId?.trim().toUpperCase() || null;
  if (wcaId && !WCA_ID_RE.test(wcaId)) {
    throw new CompetitionIncidentError("El WCA ID no es válido");
  }
  const notes = input.notes?.trim() ?? "";
  if (notes.length > 2000) {
    throw new CompetitionIncidentError("Las notas son demasiado largas");
  }
  return {
    eventId,
    roundNumber: input.roundNumber,
    attempt: input.attempt,
    registrantId:
      typeof input.registrantId === "number" &&
      Number.isInteger(input.registrantId)
        ? input.registrantId
        : null,
    competitorName,
    wcaId,
    notes,
    delegateUserId: input.delegateUserId?.trim() || null,
  };
}

export async function listCompetitionIncidents(
  dbOrTx: DbOrTx,
  competitionId: number,
): Promise<CompetitionIncidentEntry[]> {
  const rows = await dbOrTx
    .select({
      id: competitionScorecardIncidents.id,
      position: competitionScorecardIncidents.position,
      eventId: competitionScorecardIncidents.eventId,
      roundNumber: competitionScorecardIncidents.roundNumber,
      attempt: competitionScorecardIncidents.attempt,
      registrantId: competitionScorecardIncidents.registrantId,
      competitorName: competitionScorecardIncidents.competitorName,
      wcaId: competitionScorecardIncidents.wcaId,
      notes: competitionScorecardIncidents.notes,
      delegateUserId: competitionScorecardIncidents.delegateUserId,
      delegateName: user.name,
    })
    .from(competitionScorecardIncidents)
    .leftJoin(user, eq(user.id, competitionScorecardIncidents.delegateUserId))
    .where(eq(competitionScorecardIncidents.competitionId, competitionId))
    .orderBy(
      asc(competitionScorecardIncidents.position),
      asc(competitionScorecardIncidents.id),
    );

  return rows.map((row) => ({
    ...row,
    attempt: isIncidentAttempt(row.attempt) ? row.attempt : "1",
  }));
}

export async function addCompetitionIncident(
  dbOrTx: DbOrTx,
  input: { competitionId: number; actorId: string; incident: IncidentInput },
) {
  const incident = normalizeIncidentInput(input.incident);
  const [stats = { count: 0, maxPosition: -1 }] = await dbOrTx
    .select({
      count: sql<number>`count(*)::int`,
      maxPosition: sql<number>`coalesce(max(${competitionScorecardIncidents.position}), -1)::int`,
    })
    .from(competitionScorecardIncidents)
    .where(eq(competitionScorecardIncidents.competitionId, input.competitionId));
  if (stats.count >= MAX_COMPETITION_INCIDENTS) {
    throw new CompetitionIncidentError(
      `Se admiten hasta ${MAX_COMPETITION_INCIDENTS} incidencias`,
    );
  }

  const [row] = await dbOrTx
    .insert(competitionScorecardIncidents)
    .values({
      competitionId: input.competitionId,
      position: stats.maxPosition + 1,
      createdByUserId: input.actorId,
      ...incident,
    })
    .returning({ id: competitionScorecardIncidents.id });
  if (!row) {
    throw new CompetitionIncidentError("No se pudo guardar la incidencia");
  }
  return row.id;
}

export async function updateCompetitionIncident(
  dbOrTx: DbOrTx,
  input: { competitionId: number; incidentId: number; incident: IncidentInput },
) {
  const incident = normalizeIncidentInput(input.incident);
  const updated = await dbOrTx
    .update(competitionScorecardIncidents)
    .set({ ...incident, updatedAt: new Date() })
    .where(
      and(
        eq(competitionScorecardIncidents.id, input.incidentId),
        eq(competitionScorecardIncidents.competitionId, input.competitionId),
      ),
    )
    .returning({ id: competitionScorecardIncidents.id });
  if (updated.length === 0) {
    throw new CompetitionIncidentError("No se encontró esa incidencia");
  }
}

export async function removeCompetitionIncident(
  dbOrTx: DbOrTx,
  input: { competitionId: number; incidentId: number },
) {
  const removed = await dbOrTx
    .delete(competitionScorecardIncidents)
    .where(
      and(
        eq(competitionScorecardIncidents.id, input.incidentId),
        eq(competitionScorecardIncidents.competitionId, input.competitionId),
      ),
    )
    .returning({ id: competitionScorecardIncidents.id });
  if (removed.length === 0) {
    throw new CompetitionIncidentError("No se encontró esa incidencia");
  }
}

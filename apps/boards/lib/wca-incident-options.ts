import { MAX_INCIDENT_ROUNDS } from "@workspace/db/competition-incident-labels";
import { log } from "@workspace/server/log";

import type { AuthenticatedWcifPerson } from "./wca-authenticated-wcif";

const WCA_API = "https://www.worldcubeassociation.org/api/v0/competitions";

export type IncidentCompetitorOption = {
  registrantId: number | null;
  name: string;
  wcaId: string | null;
};

export type IncidentEventOption = {
  eventId: string;
  roundCount: number;
};

export type IncidentWcifOptions = {
  competitors: IncidentCompetitorOption[];
  events: IncidentEventOption[];
};

export type PublicWcifForIncidents = {
  persons?: AuthenticatedWcifPerson[] | null;
  events?: ReadonlyArray<{
    id?: string | null;
    rounds?: ReadonlyArray<unknown> | null;
  }> | null;
};

/** Accepted competitors plus each event's round count, from the public WCIF. */
export function incidentOptionsFromWcif(
  wcif: PublicWcifForIncidents | null | undefined,
): IncidentWcifOptions {
  const competitors: IncidentCompetitorOption[] = [];
  for (const person of wcif?.persons ?? []) {
    const registration = person.registration;
    if (!registration || registration.status !== "accepted") continue;
    if (registration.isCompeting === false) continue;
    const name = person.name?.trim();
    if (!name) continue;
    competitors.push({
      registrantId:
        typeof person.registrantId === "number" ? person.registrantId : null,
      name,
      wcaId: person.wcaId?.trim().toUpperCase() || null,
    });
  }
  competitors.sort((a, b) =>
    a.name.localeCompare(b.name, "es", { sensitivity: "base" }),
  );

  const events: IncidentEventOption[] = [];
  for (const event of wcif?.events ?? []) {
    const eventId = event.id?.trim();
    if (!eventId) continue;
    const rounds = event.rounds?.length ?? 0;
    events.push({
      eventId,
      roundCount: Math.min(Math.max(rounds, 1), MAX_INCIDENT_ROUNDS),
    });
  }

  return { competitors, events };
}

export async function fetchPublicWcifForIncidents(
  wcaCompetitionId: string,
): Promise<PublicWcifForIncidents | null> {
  try {
    const response = await fetch(
      `${WCA_API}/${encodeURIComponent(wcaCompetitionId)}/wcif/public`,
      {
        headers: { Accept: "application/json" },
        cache: "no-store",
      },
    );
    if (!response.ok) {
      log.warn("wca.public_wcif_incidents_failed", {
        competitionId: wcaCompetitionId,
        status: response.status,
      });
      return null;
    }
    return (await response.json()) as PublicWcifForIncidents;
  } catch (error) {
    log.error("wca.public_wcif_incidents_network", {
      competitionId: wcaCompetitionId,
      error,
    });
    return null;
  }
}

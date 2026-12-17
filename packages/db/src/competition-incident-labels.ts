/** Attempt slots on a scorecard: five regular attempts plus two extras. */
export const INCIDENT_ATTEMPTS = ["1", "2", "3", "4", "5", "E1", "E2"] as const;

export type IncidentAttempt = (typeof INCIDENT_ATTEMPTS)[number];

export const MAX_INCIDENT_ROUNDS = 4;

export function isIncidentAttempt(value: string): value is IncidentAttempt {
  return (INCIDENT_ATTEMPTS as readonly string[]).includes(value);
}

export function incidentAttemptLabel(attempt: string) {
  return attempt.startsWith("E") ? attempt : `A${attempt}`;
}

export function incidentRoundLabel(roundNumber: number) {
  return `R${roundNumber}`;
}

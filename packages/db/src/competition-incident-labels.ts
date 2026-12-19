/** Attempt slots on a scorecard: five regular attempts plus two extras. */
export const INCIDENT_ATTEMPTS = ["1", "2", "3", "4", "5", "E1", "E2"] as const;

export type IncidentAttempt = (typeof INCIDENT_ATTEMPTS)[number];

export const MAX_INCIDENT_ROUNDS = 4;

/** Common incidents from the WCA Delegate Handbook (excluding 4-pad mode). */
export const COMMON_INCIDENT_NOTES = [
  "The timer was not reset or was not turned on.",
  "The competitor reported a duplicate scramble.",
  "The competitor reported that the puzzle does not belong to them.",
  "The competitor saw the scramble before the attempt.",
  "The judge lifted the puzzle cover before the competitor was ready.",
  'The judge did not call "8 seconds" or "12 seconds" after those times had elapsed.',
  "The judge did not follow the inspection phase protocol correctly.",
  "Competitor was found using a non-permitted object.",
  "The competitor was competing with an illegal puzzle.",
  "The timer was reset before time could be fully written on score sheet.",
  "The timer stopped early.",
  "The competitor reported a misscramble.",
] as const;

export function isIncidentAttempt(value: string): value is IncidentAttempt {
  return (INCIDENT_ATTEMPTS as readonly string[]).includes(value);
}

export function incidentAttemptLabel(attempt: string) {
  return attempt.startsWith("E") ? attempt : `A${attempt}`;
}

export function incidentRoundLabel(roundNumber: number) {
  return `R${roundNumber}`;
}

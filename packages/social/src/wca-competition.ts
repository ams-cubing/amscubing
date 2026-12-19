import { extractFirstImageUrl } from "./competition-logo";
import { log } from "@workspace/server/log";

export type WcaCompetitionDetails = {
  id: string;
  name: string | null;
  shortName: string | null;
  information: string | null;
  url: string;
  /** First image from WCA information, if any. */
  logoUrl: string | null;
  city: string | null;
  venueName: string | null;
  venueAddress: string | null;
  venueDetails: string | null;
  eventIds: string[];
  competitorLimit: number | null;
  registrationOpen: string | null;
  registrationClose: string | null;
  /** ISO date `YYYY-MM-DD` from WCA `start_date`. */
  startDate: string | null;
  /** ISO date `YYYY-MM-DD` from WCA `end_date`. */
  endDate: string | null;
  mainEventId: string | null;
  /** Official WCA delegates listed on the competition. */
  delegates: WcaPersonRef[];
  /** WCA organizers listed on the competition. */
  organizers: WcaPersonRef[];
};

export type WcaPersonRef = {
  wcaId: string;
  name: string;
  avatarUrl: string | null;
};

type WcaApiPerson = {
  wca_id?: string | null;
  name?: string | null;
  avatar?: { url?: string | null } | null;
};

export function extractWcaCompetitionId(
  wcaCompetitionUrl: string,
): string | null {
  const match = wcaCompetitionUrl.match(/competitions\/([^/?#]+)/);
  return match?.[1] ?? null;
}

export function normalizeWcaCompetitionUrl(url: string): string {
  const trimmed = url.trim();
  const id = extractWcaCompetitionId(trimmed);
  if (id) {
    return `https://www.worldcubeassociation.org/competitions/${id}`;
  }
  return trimmed;
}

/** `not_found` also covers competitions the WCA hasn't made public yet. */
export type WcaCompetitionFetchFailureReason =
  | "invalid_url"
  | "not_found"
  | "error";

export type WcaCompetitionFetchResult =
  | { ok: true; competition: WcaCompetitionDetails }
  | { ok: false; reason: WcaCompetitionFetchFailureReason; message: string };

/** Fetches a real WCA competition by URL. Logo is optional. */
export async function fetchWcaCompetition(
  wcaCompetitionUrl: string,
): Promise<WcaCompetitionFetchResult> {
  const id = extractWcaCompetitionId(wcaCompetitionUrl);
  if (!id) {
    return {
      ok: false,
      reason: "invalid_url",
      message:
        "La URL de la WCA no es válida. Usa un enlace como https://www.worldcubeassociation.org/competitions/...",
    };
  }

  try {
    const response = await fetch(
      `https://www.worldcubeassociation.org/api/v0/competitions/${id}`,
      {
        headers: { Accept: "application/json" },
        cache: "no-store",
      },
    );

    if (response.status === 404) {
      return {
        ok: false,
        reason: "not_found",
        message:
          "La competencia aún no es pública en la WCA (o su ID cambió). Verifica la URL.",
      };
    }

    if (!response.ok) {
      return {
        ok: false,
        reason: "error",
        message: `No se pudo obtener la competencia de la WCA (${response.status}). Verifica la URL.`,
      };
    }

    const data = (await response.json()) as {
      id?: string;
      name?: string | null;
      short_name?: string | null;
      information?: string | null;
      url?: string;
      city?: string | null;
      venue?: string | null;
      venue_address?: string | null;
      venue_details?: string | null;
      event_ids?: string[] | null;
      competitor_limit?: number | null;
      registration_open?: string | null;
      registration_close?: string | null;
      start_date?: string | null;
      end_date?: string | null;
      main_event_id?: string | null;
      delegates?: WcaApiPerson[] | null;
      organizers?: WcaApiPerson[] | null;
    };

    const venueName = plainTextFromWcaMarkup(data.venue);
    const venueAddress = plainTextFromWcaMarkup(data.venue_address);
    const venueDetails = plainTextFromWcaMarkup(data.venue_details);

    return {
      ok: true,
      competition: {
        id: data.id ?? id,
        name: data.name ?? null,
        shortName: data.short_name ?? null,
        information: data.information ?? null,
        url:
          data.url ?? `https://www.worldcubeassociation.org/competitions/${id}`,
        logoUrl: extractFirstImageUrl(data.information),
        city: data.city?.trim() || null,
        venueName,
        venueAddress,
        venueDetails,
        eventIds: Array.isArray(data.event_ids) ? data.event_ids : [],
        competitorLimit:
          typeof data.competitor_limit === "number" && data.competitor_limit > 0
            ? data.competitor_limit
            : null,
        registrationOpen:
          typeof data.registration_open === "string" &&
          data.registration_open.trim()
            ? data.registration_open.trim()
            : null,
        registrationClose:
          typeof data.registration_close === "string" &&
          data.registration_close.trim()
            ? data.registration_close.trim()
            : null,
        startDate: parseWcaIsoDate(data.start_date),
        endDate: parseWcaIsoDate(data.end_date),
        mainEventId:
          typeof data.main_event_id === "string" && data.main_event_id.trim()
            ? data.main_event_id.trim()
            : null,
        delegates: parseWcaPeople(data.delegates),
        organizers: parseWcaPeople(data.organizers),
      },
    };
  } catch (error) {
    log.error("social.wca_competition_fetch_failed", { error });
    return {
      ok: false,
      reason: "error",
      message: "Error al consultar la API de la WCA. Inténtalo de nuevo.",
    };
  }
}

/**
 * WCA venue fields are often HTML and/or markdown links
 * (e.g. `[Globo, Museo de la Niñez](https://…)`). Social captions need the
 * plain label only.
 */
export function plainTextFromWcaMarkup(
  value: string | null | undefined,
): string | null {
  if (!value) return null;
  const text = value
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > 0 ? text : null;
}

function parseWcaPeople(people: WcaApiPerson[] | null | undefined): WcaPersonRef[] {
  if (!Array.isArray(people)) return [];
  const seen = new Set<string>();
  const result: WcaPersonRef[] = [];
  for (const person of people) {
    const wcaId = person.wca_id?.trim().toUpperCase();
    const name = person.name?.trim();
    if (!wcaId || !name || seen.has(wcaId)) continue;
    seen.add(wcaId);
    result.push({
      wcaId,
      name,
      avatarUrl: person.avatar?.url?.trim() || null,
    });
  }
  return result;
}

function parseWcaIsoDate(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : null;
}

import { log } from "@workspace/server/log";

export const STAFF_WCA_ID_RE = /^\d{4}[A-Z]{4}\d{2}$/;

const WCA_PERSONS_API = "https://www.worldcubeassociation.org/api/v0/persons";

type WcaPersonResponse = {
  person?: {
    wca_id?: string | null;
    name?: string | null;
  } | null;
};

export type WcaPersonLookup =
  | { ok: true; wcaId: string; name: string }
  | { ok: false; reason: "invalid" | "not_found" | "unavailable" };

export function normalizeStaffWcaId(value: string): string | null {
  const wcaId = value.trim().toUpperCase();
  return STAFF_WCA_ID_RE.test(wcaId) ? wcaId : null;
}

/** Public WCA person profile. Does not create an AMS account. */
export async function fetchWcaPersonName(
  wcaId: string,
): Promise<WcaPersonLookup> {
  const normalized = normalizeStaffWcaId(wcaId);
  if (!normalized) return { ok: false, reason: "invalid" };

  try {
    const response = await fetch(
      `${WCA_PERSONS_API}/${encodeURIComponent(normalized)}`,
      {
        headers: { Accept: "application/json" },
        cache: "no-store",
      },
    );
    if (response.status === 404) {
      return { ok: false, reason: "not_found" };
    }
    if (!response.ok) {
      log.warn("boards.staff_wca_lookup_http", {
        wcaId: normalized,
        status: response.status,
      });
      return { ok: false, reason: "unavailable" };
    }

    const data = (await response.json()) as WcaPersonResponse;
    const name = data.person?.name?.trim().replace(/\s+/g, " ") ?? "";
    if (!name) return { ok: false, reason: "not_found" };
    return { ok: true, wcaId: normalized, name };
  } catch (error) {
    log.warn("boards.staff_wca_lookup_failed", {
      wcaId: normalized,
      error,
    });
    return { ok: false, reason: "unavailable" };
  }
}

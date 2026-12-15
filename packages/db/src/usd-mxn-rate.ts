/** Fallback when Frankfurter is unreachable (≈ Banxico-ish reference). */
export const FALLBACK_MXN_PER_USD = 20;

const FRANKFURTER_USD_MXN = "https://api.frankfurter.dev/v2/rate/usd/mxn";
/** Cache FX for hours so budget loads do not hit the API every time. */
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 4_000;

export type UsdMxnRate = {
  mxnPerUsd: number;
  date: string | null;
  source: "live" | "fallback";
};

type CacheEntry = {
  rate: UsdMxnRate;
  fetchedAt: number;
};

let cache: CacheEntry | null = null;
let inFlight: Promise<UsdMxnRate> | null = null;

function isValidRate(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

/**
 * Latest USD→MXN reference rate (Frankfurter), with in-memory cache and
 * fallback. Safe to call from server budget sync on every sheet load.
 */
export async function getUsdMxnRate(): Promise<UsdMxnRate> {
  const now = Date.now();
  if (cache && now - cache.fetchedAt < CACHE_TTL_MS) {
    return cache.rate;
  }
  if (inFlight) return inFlight;

  inFlight = (async () => {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
      const res = await fetch(FRANKFURTER_USD_MXN, {
        headers: { Accept: "application/json" },
        signal: controller.signal,
        cache: "no-store",
      });
      clearTimeout(timer);
      if (!res.ok) throw new Error(`frankfurter ${res.status}`);
      const body = (await res.json()) as {
        rate?: number;
        date?: string;
      };
      if (!isValidRate(body.rate)) throw new Error("frankfurter invalid rate");
      const rate: UsdMxnRate = {
        mxnPerUsd: body.rate,
        date: body.date?.trim() || null,
        source: "live",
      };
      cache = { rate, fetchedAt: Date.now() };
      return rate;
    } catch {
      const rate: UsdMxnRate = {
        mxnPerUsd: FALLBACK_MXN_PER_USD,
        date: null,
        source: "fallback",
      };
      // Cache failures briefly so a downed API does not retry every request.
      cache = { rate, fetchedAt: Date.now() - CACHE_TTL_MS + 15 * 60 * 1000 };
      return rate;
    } finally {
      inFlight = null;
    }
  })();

  return inFlight;
}

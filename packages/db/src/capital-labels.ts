import type { amsCompetitionSettlements } from "./schema/capital";

export {
  formatMxnCents,
  formatMxnCents as formatMxnFromCents,
} from "./budget-labels";

export type AmsSettlementStatus =
  (typeof amsCompetitionSettlements.$inferSelect)["status"];

export const AMS_SETTLEMENT_STATUS_LABELS: Record<AmsSettlementStatus, string> =
  {
    pending: "Pendiente",
    settled: "Liquidado",
  };

export type CapitalHolderSummary = {
  holderUserId: string | null;
  holderName: string;
  holderWcaId: string | null;
  reserveInCents: number;
  expensesOutCents: number;
  capitalCents: number;
  remanentesCents: number;
  totalCents: number;
};

export type CapitalSummary = {
  holders: CapitalHolderSummary[];
  totals: {
    reserveInCents: number;
    expensesOutCents: number;
    capitalCents: number;
    remanentesCents: number;
    totalCents: number;
  };
};

export type SettlementSummaryInput = {
  status: AmsSettlementStatus;
  holderUserId: string | null;
  holderName?: string | null;
  holderWcaId?: string | null;
  amsReserveCents: number | null;
  remanenteCents: number | null;
};

export type ExpenseSummaryInput = {
  holderUserId: string | null;
  holderName?: string | null;
  holderWcaId?: string | null;
  amountCents: number;
};

export function computeCapitalSummary(
  settlements: SettlementSummaryInput[],
  expenses: ExpenseSummaryInput[],
): CapitalSummary {
  const byHolder = new Map<string, CapitalHolderSummary>();

  function getOrCreate(
    holderUserId: string | null,
    holderName?: string | null,
    holderWcaId?: string | null,
  ): CapitalHolderSummary {
    const key = holderUserId ?? "__unassigned__";
    let entry = byHolder.get(key);
    if (!entry) {
      entry = {
        holderUserId,
        holderName: holderName?.trim() || "Sin delegado asignado",
        holderWcaId: holderWcaId ?? null,
        reserveInCents: 0,
        expensesOutCents: 0,
        capitalCents: 0,
        remanentesCents: 0,
        totalCents: 0,
      };
      byHolder.set(key, entry);
    }
    return entry;
  }

  for (const s of settlements) {
    if (s.status === "pending") continue;
    const reserve = s.amsReserveCents ?? 0;
    const remanente = s.remanenteCents ?? 0;
    if (reserve === 0 && remanente === 0 && !s.holderUserId) continue;
    const entry = getOrCreate(s.holderUserId, s.holderName, s.holderWcaId);
    entry.reserveInCents += reserve;
    entry.remanentesCents += remanente;
  }

  for (const e of expenses) {
    const entry = getOrCreate(e.holderUserId, e.holderName, e.holderWcaId);
    entry.expensesOutCents += e.amountCents;
  }

  const holders: CapitalHolderSummary[] = [];
  const totals = {
    reserveInCents: 0,
    expensesOutCents: 0,
    capitalCents: 0,
    remanentesCents: 0,
    totalCents: 0,
  };

  for (const entry of byHolder.values()) {
    entry.capitalCents = entry.reserveInCents - entry.expensesOutCents;
    entry.totalCents = entry.capitalCents + entry.remanentesCents;
    totals.reserveInCents += entry.reserveInCents;
    totals.expensesOutCents += entry.expensesOutCents;
    totals.capitalCents += entry.capitalCents;
    totals.remanentesCents += entry.remanentesCents;
    totals.totalCents += entry.totalCents;
    holders.push(entry);
  }

  holders.sort((a, b) => {
    if (a.holderUserId === null) return 1;
    if (b.holderUserId === null) return -1;
    return a.holderName.localeCompare(b.holderName, "es");
  });

  return { holders, totals };
}

export function settlementGroupKey(row: {
  competitionId: number | null;
  competitionName: string;
}): string {
  if (row.competitionId !== null) return `comp:${row.competitionId}`;
  return `name:${row.competitionName.trim().toLowerCase()}`;
}

export function getMexicoTodayIso(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Mexico_City",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Adds 1 calendar year to an ISO date (`YYYY-MM-DD`).
 * Leap day (`YYYY-02-29`) clamps to `02-28` in non-leap years.
 */
export function addOneYearIso(isoDate: string): string {
  const match = ISO_DATE_RE.exec(isoDate);
  if (!match) return isoDate;
  const year = Number(match[1]) + 1;
  const month = Number(match[2]);
  const day = Number(match[3]);
  const isLeap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const clampedDay = month === 2 && day === 29 && !isLeap ? 28 : day;
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(clampedDay).padStart(2, "0")}`;
}

/**
 * Resolves the effective expiry date for a remanente:
 * explicit `remanenteExpiresOn` if set, otherwise 1 year after the
 * competition's `endDate` (or the settlement's `date` if unlinked).
 */
export function resolveRemanenteExpiresOn(input: {
  remanenteExpiresOn?: string | null;
  competitionEndDate?: string | null;
  settlementDate?: string | null;
}): string | null {
  if (input.remanenteExpiresOn) return input.remanenteExpiresOn;
  const baseDate = input.competitionEndDate || input.settlementDate || null;
  return baseDate ? addOneYearIso(baseDate) : null;
}

/**
 * Returns the set of settlement group keys whose net remanente is > 0 and
 * whose latest remanente_expires_on is strictly before `todayIso`.
 */
export function computeExpiredRemanenteKeys(
  settlements: {
    status: AmsSettlementStatus;
    competitionId: number | null;
    competitionName: string;
    remanenteCents: number | null;
    remanenteExpiresOn: string | null;
  }[],
  todayIso: string = getMexicoTodayIso(),
): Set<string> {
  const netByKey = new Map<string, number>();
  const expiryByKey = new Map<string, string>();

  for (const s of settlements) {
    if (s.status === "pending") continue;
    const key = settlementGroupKey(s);
    netByKey.set(key, (netByKey.get(key) ?? 0) + (s.remanenteCents ?? 0));
    if (s.remanenteExpiresOn) {
      const prev = expiryByKey.get(key);
      if (!prev || s.remanenteExpiresOn > prev) {
        expiryByKey.set(key, s.remanenteExpiresOn);
      }
    }
  }

  const expired = new Set<string>();
  for (const [key, net] of netByKey.entries()) {
    const exp = expiryByKey.get(key);
    if (net > 0 && exp && exp < todayIso) {
      expired.add(key);
    }
  }
  return expired;
}

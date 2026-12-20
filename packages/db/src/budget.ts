import { and, asc, eq, inArray } from "drizzle-orm";

import type { db } from "./index";
import { getAvailableRemanentesForCompetition } from "./capital";
import {
  ACTUALS_EDITABLE_STATUS_BY_STAGE,
  ALWAYS_SYSTEM_FEE_CATEGORIES,
  BUDGET_LINE_CATEGORY_LABELS,
  DEFAULT_EXPENSE_CATEGORIES,
  FEE_FLOOR_CENTS_PER_COMPETITOR,
  FEE_RATE_BPS,
  FINAL_DUES_COUNT_STATUSES,
  PAYING_COUNT_SYNC_STATUSES,
  PLAN_EDITABLE_STATUSES,
  resolveLineTotalCents,
  STRIPE_FEE_CATEGORY,
  STRIPE_FIXED_CENTS,
  STRIPE_RATE_BPS,
  WCA_BAND_FEE_RATE_BPS,
  WCA_BAND_FLOOR_USD_CENTS,
  WCA_DUES_CATEGORY,
  type BudgetLineCategory,
  type BudgetReceiptStatus,
  type BudgetSpendStatus,
  type BudgetStatus,
  type SponsorType,
} from "./budget-labels";
import { getUsdMxnRate, type UsdMxnRate } from "./usd-mxn-rate";

export { resolveLineTotalCents };
export type { UsdMxnRate };
import {
  competitionBudgetLines,
  competitionBudgets,
  competitionSponsors,
  type CompetitionBudget,
  type CompetitionBudgetLine,
  type CompetitionSponsor,
} from "./schema/budget";
import { competitions } from "./schema/competitions";
import { amsCompetitionSettlements } from "./schema/capital";
import { equipmentTypes } from "./schema/equipment";
import {
  EquipmentError,
  registerAcquisition,
  type EquipmentDb,
} from "./equipment";

export class BudgetError extends Error {}

type DbOrTx = Pick<
  typeof db,
  "select" | "insert" | "update" | "delete" | "query" | "transaction"
>;

export type BudgetLineInput = {
  id?: number;
  kind: "expense" | "income";
  category: BudgetLineCategory;
  label: string;
  expectedCents: number;
  actualCents?: number | null;
  expectedQuantity?: number | null;
  expectedUnitCents?: number | null;
  actualQuantity?: number | null;
  actualUnitCents?: number | null;
  notes?: string | null;
};

export type BudgetSummary = {
  expectedExpenseCents: number;
  expectedIncomeCents: number;
  expectedNetCents: number;
  actualExpenseCents: number;
  actualIncomeCents: number;
  actualNetCents: number;
  breakEvenCompetitors: number | null;
};

/** Live WCA Band-2 dues in USD + MXN estimate from the current FX rate. */
export type WcaDuesEstimate = {
  mxnPerUsd: number;
  rateDate: string | null;
  rateSource: "live" | "fallback";
  /** Official WCA dues (USD cents) for expected competitor count. */
  planUsdCents: number;
  planEstimatedMxnCents: number;
  /** Official WCA dues (USD cents) for participating/accepted competitor count. */
  actualUsdCents: number;
  actualEstimatedMxnCents: number;
};

export type CompetitionBudgetSheet = {
  competition: {
    id: number;
    name: string | null;
    city: string;
    capacity: number;
  };
  budget: CompetitionBudget;
  lines: CompetitionBudgetLine[];
  sponsors: CompetitionSponsor[];
  summary: BudgetSummary;
  wcaDuesEstimate: WcaDuesEstimate;
};

function assertNonNegativeCents(value: number, label: string) {
  if (!Number.isInteger(value) || value < 0) {
    throw new BudgetError(`${label} inválido`);
  }
}

const WCA_API = "https://www.worldcubeassociation.org/api/v0/competitions";

/** AMS dues: max(5% of MXN fee, $10 MXN) × count. */
export function duesCents(feePerCompetitorCents: number, count: number) {
  if (count <= 0) return 0;
  const percentPer = Math.round(
    (Math.max(0, feePerCompetitorCents) * FEE_RATE_BPS) / 10_000,
  );
  return count * Math.max(percentPer, FEE_FLOOR_CENTS_PER_COMPETITOR);
}

/**
 * Official WCA dues for Mexico (Band 2), in USD cents:
 * max($0.50, 5% of base entry fee converted to USD) × count.
 */
export function wcaDuesUsdCents(opts: {
  feeMxnCents: number;
  count: number;
  mxnPerUsd: number;
}) {
  if (opts.count <= 0 || opts.mxnPerUsd <= 0) return 0;
  const feeUsdCents = Math.round(
    Math.max(0, opts.feeMxnCents) / opts.mxnPerUsd,
  );
  const percentPer = Math.round(
    (feeUsdCents * WCA_BAND_FEE_RATE_BPS) / 10_000,
  );
  return opts.count * Math.max(percentPer, WCA_BAND_FLOOR_USD_CENTS);
}

/** Convert WCA USD dues to an MXN estimate at the given FX rate. */
export function wcaDuesEstimatedMxnCents(
  usdCents: number,
  mxnPerUsd: number,
) {
  if (usdCents <= 0 || mxnPerUsd <= 0) return 0;
  return Math.round(usdCents * mxnPerUsd);
}

export function buildWcaDuesEstimate(opts: {
  feeMxnCents: number;
  planCount: number;
  actualCount: number;
  rate: UsdMxnRate;
  waived: boolean;
}): WcaDuesEstimate {
  const planUsdCents = opts.waived
    ? 0
    : wcaDuesUsdCents({
        feeMxnCents: opts.feeMxnCents,
        count: opts.planCount,
        mxnPerUsd: opts.rate.mxnPerUsd,
      });
  const actualUsdCents = opts.waived
    ? 0
    : wcaDuesUsdCents({
        feeMxnCents: opts.feeMxnCents,
        count: opts.actualCount,
        mxnPerUsd: opts.rate.mxnPerUsd,
      });
  return {
    mxnPerUsd: opts.rate.mxnPerUsd,
    rateDate: opts.rate.date,
    rateSource: opts.rate.source,
    planUsdCents,
    planEstimatedMxnCents: wcaDuesEstimatedMxnCents(
      planUsdCents,
      opts.rate.mxnPerUsd,
    ),
    actualUsdCents,
    actualEstimatedMxnCents: wcaDuesEstimatedMxnCents(
      actualUsdCents,
      opts.rate.mxnPerUsd,
    ),
  };
}

/** Stripe MX domestic estimate: 3.6% of gross + $3 MXN per successful charge. */
export function stripeFeeCents(grossCents: number, chargeCount: number) {
  const percent = Math.round(
    (Math.max(0, grossCents) * STRIPE_RATE_BPS) / 10_000,
  );
  const fixed = Math.max(0, chargeCount) * STRIPE_FIXED_CENTS;
  return percent + fixed;
}

function normalizeOptionalQuantity(
  value: number | null | undefined,
  label: string,
): number | null {
  if (value == null) return null;
  if (!Number.isInteger(value) || value < 0) {
    throw new BudgetError(`${label} inválida`);
  }
  return value;
}

function normalizeOptionalUnitCents(
  value: number | null | undefined,
  label: string,
): number | null {
  if (value == null) return null;
  assertNonNegativeCents(value, label);
  return value;
}

/** WCIF roles that usually do not pay the entry fee. */
export const FREE_ENTRY_WCIF_ROLES = new Set([
  "delegate",
  "trainee-delegate",
  "organizer",
]);

export function countPayingCompetitors(
  persons: ReadonlyArray<{
    roles?: string[] | null;
    registration?: {
      status?: string | null;
      isCompeting?: boolean | null;
    } | null;
    [key: string]: unknown;
  }>,
) {
  let acceptedCompeting = 0;
  let excludedStaff = 0;
  let payingCompetitors = 0;

  for (const person of persons) {
    const registration = person.registration;
    if (!registration || registration.status !== "accepted") continue;
    if (registration.isCompeting === false) continue;

    acceptedCompeting += 1;
    const roles = person.roles ?? [];
    if (roles.some((role) => FREE_ENTRY_WCIF_ROLES.has(role))) {
      excludedStaff += 1;
      continue;
    }
    payingCompetitors += 1;
  }

  return { acceptedCompeting, excludedStaff, payingCompetitors };
}

export type WcifEventsForResults = ReadonlyArray<{
  rounds?: ReadonlyArray<{
    results?: ReadonlyArray<{ personId?: number | null }> | null;
  }> | null;
}> | null | undefined;

/**
 * Registrant IDs (`personId` in round results) with at least one WCIF result.
 * Returns null when the WCIF has no results yet (pre-competition / mid stage).
 */
export function registrantIdsWithResults(
  events: WcifEventsForResults,
): Set<number> | null {
  const ids = new Set<number>();
  let hasResults = false;
  for (const event of events ?? []) {
    for (const round of event.rounds ?? []) {
      const results = round.results;
      if (!Array.isArray(results) || results.length === 0) continue;
      hasResults = true;
      for (const result of results) {
        if (typeof result.personId === "number") ids.add(result.personId);
      }
    }
  }
  return hasResults ? ids : null;
}

/**
 * Unique competitors with at least one WCIF result (`personId` = registrantId).
 * Returns null when the WCIF has no results yet (pre-competition / mid stage).
 */
export function countCompetitorsWithResults(
  events: WcifEventsForResults,
): number | null {
  const ids = registrantIdsWithResults(events);
  return ids ? ids.size : null;
}

/**
 * Competitor count for Cuota WCA/AMS actuals.
 * Informe final (`mid_approved`+): participated → accepted → paying → plan.
 * Plan / mid entregas: accepted → paying → plan (ignore results).
 */
export function actualDuesCompetitorCount(
  budget: Pick<
    CompetitionBudget,
    | "status"
    | "participatingCompetitorCount"
    | "acceptedCompetitorCount"
    | "payingCompetitorCount"
    | "expectedCompetitorCount"
  >,
) {
  const useParticipating = FINAL_DUES_COUNT_STATUSES.includes(budget.status);
  if (useParticipating && budget.participatingCompetitorCount != null) {
    return budget.participatingCompetitorCount;
  }
  return (
    budget.acceptedCompetitorCount ??
    budget.payingCompetitorCount ??
    budget.expectedCompetitorCount
  );
}

function extractWcaCompetitionId(wcaCompetitionUrl: string): string | null {
  const match = wcaCompetitionUrl.match(/competitions\/([^/?#]+)/);
  return match?.[1] ?? null;
}

/**
 * Soft-fetch WCA payment and on-the-spot registration flags
 * (and paying count when past plan approval).
 * Leaves previous values on network/API failure.
 */
export async function refreshBudgetUsesStripeFromWca(
  dbx: DbOrTx,
  competitionId: number,
  opts?: { syncPayingCount?: boolean },
): Promise<{
  usesStripe: boolean;
  onTheSpotRegistration: boolean;
  payingCompetitorCount?: number;
  acceptedCompetitorCount?: number;
  participatingCompetitorCount?: number | null;
} | null> {
  const competition = await dbx.query.competitions.findFirst({
    where: eq(competitions.id, competitionId),
    columns: { wcaCompetitionUrl: true },
  });
  const wcaUrl = competition?.wcaCompetitionUrl?.trim();
  if (!wcaUrl) return null;

  const wcaId = extractWcaCompetitionId(wcaUrl);
  if (!wcaId) return null;

  try {
    const syncPaying = opts?.syncPayingCount === true;
    const [compRes, wcifRes] = await Promise.all([
      fetch(`${WCA_API}/${encodeURIComponent(wcaId)}`, {
        headers: { Accept: "application/json" },
        cache: "no-store",
      }),
      syncPaying
        ? fetch(`${WCA_API}/${encodeURIComponent(wcaId)}/wcif/public`, {
            headers: { Accept: "application/json" },
            cache: "no-store",
          })
        : Promise.resolve(null),
    ]);
    if (!compRes.ok) return null;
    const data = (await compRes.json()) as {
      "using_payment_integrations?"?: boolean | null;
      on_the_spot_registration?: boolean | null;
    };
    const usesStripe = data["using_payment_integrations?"] === true;
    const onTheSpotRegistration = data.on_the_spot_registration === true;

    let payingCompetitorCount: number | undefined;
    let acceptedCompetitorCount: number | undefined;
    let participatingCompetitorCount: number | null | undefined;
    if (syncPaying && wcifRes?.ok) {
      const wcif = (await wcifRes.json()) as {
        persons?: Parameters<typeof countPayingCompetitors>[0] | null;
        events?: Parameters<typeof countCompetitorsWithResults>[0];
      };
      const counts = countPayingCompetitors(wcif.persons ?? []);
      payingCompetitorCount = counts.payingCompetitors;
      acceptedCompetitorCount = counts.acceptedCompeting;
      participatingCompetitorCount = countCompetitorsWithResults(wcif.events);
    }

    await dbx
      .update(competitionBudgets)
      .set({
        usesStripe,
        usesStripeFromWca: true,
        onTheSpotRegistration,
        ...(payingCompetitorCount != null ? { payingCompetitorCount } : {}),
        ...(acceptedCompetitorCount != null
          ? { acceptedCompetitorCount }
          : {}),
        ...(participatingCompetitorCount !== undefined
          ? { participatingCompetitorCount }
          : {}),
        updatedAt: new Date(),
      })
      .where(eq(competitionBudgets.competitionId, competitionId));

    return {
      usesStripe,
      onTheSpotRegistration,
      ...(payingCompetitorCount != null ? { payingCompetitorCount } : {}),
      ...(acceptedCompetitorCount != null ? { acceptedCompetitorCount } : {}),
      ...(participatingCompetitorCount !== undefined
        ? { participatingCompetitorCount }
        : {}),
    };
  } catch {
    return null;
  }
}

/**
 * Set Stripe flag. Pass `fromWca: true` after a successful WCA read/prefill;
 * manual toggles leave `usesStripeFromWca` false so editors can change it
 * until WCA reports.
 */
export async function setBudgetUsesStripe(
  dbx: DbOrTx,
  competitionId: number,
  usesStripe: boolean,
  opts?: { fromWca?: boolean },
) {
  const fromWca = opts?.fromWca === true;
  await dbx
    .update(competitionBudgets)
    .set({
      usesStripe,
      usesStripeFromWca: fromWca,
      updatedAt: new Date(),
    })
    .where(eq(competitionBudgets.competitionId, competitionId));
}

/** Delegate-only: waive or restore WCA/AMS dues for a competition. */
export async function setBudgetWaiveDues(
  dbx: DbOrTx,
  competitionId: number,
  input: { waiveWcaDues?: boolean; waiveAmsDues?: boolean },
) {
  const budget = await dbx.query.competitionBudgets.findFirst({
    where: eq(competitionBudgets.competitionId, competitionId),
    columns: { status: true, waiveWcaDues: true, waiveAmsDues: true },
  });
  if (!budget) throw new BudgetError("Presupuesto no encontrado");
  if (budget.status === "closed") {
    throw new BudgetError("El presupuesto ya está cerrado");
  }

  const next = {
    waiveWcaDues: input.waiveWcaDues ?? budget.waiveWcaDues,
    waiveAmsDues: input.waiveAmsDues ?? budget.waiveAmsDues,
  };

  await dbx
    .update(competitionBudgets)
    .set({ ...next, updatedAt: new Date() })
    .where(eq(competitionBudgets.competitionId, competitionId));
}

/**
 * Delegate-only: set or clear the Cuota WCA actual override (MXN cents).
 * Use the WFC invoice amount converted to MXN; null restores the formula.
 */
export async function setBudgetWcaDuesOverride(
  dbx: DbOrTx,
  competitionId: number,
  wcaDuesOverrideActualCents: number | null,
) {
  const budget = await dbx.query.competitionBudgets.findFirst({
    where: eq(competitionBudgets.competitionId, competitionId),
    columns: { status: true },
  });
  if (!budget) throw new BudgetError("Presupuesto no encontrado");
  if (budget.status === "closed") {
    throw new BudgetError("El presupuesto ya está cerrado");
  }
  if (wcaDuesOverrideActualCents != null) {
    assertNonNegativeCents(wcaDuesOverrideActualCents, "Cuota WCA");
  }

  await dbx
    .update(competitionBudgets)
    .set({
      wcaDuesOverrideActualCents,
      updatedAt: new Date(),
    })
    .where(eq(competitionBudgets.competitionId, competitionId));
}

/** Persist WCIF paying count (e.g. after Prefijar). */
export async function setBudgetPayingCompetitorCount(
  dbx: DbOrTx,
  competitionId: number,
  payingCompetitorCount: number,
) {
  if (
    !Number.isInteger(payingCompetitorCount) ||
    payingCompetitorCount < 0
  ) {
    throw new BudgetError("Número de inscritos que pagan inválido");
  }
  await dbx
    .update(competitionBudgets)
    .set({ payingCompetitorCount, updatedAt: new Date() })
    .where(eq(competitionBudgets.competitionId, competitionId));
}

export function summarizeBudgetLines(
  lines: Pick<
    CompetitionBudgetLine,
    "kind" | "category" | "expectedCents" | "actualCents"
  >[],
  feeCentsPerCompetitor: number,
): BudgetSummary {
  let expectedExpenseCents = 0;
  let expectedIncomeCents = 0;
  let actualExpenseCents = 0;
  let actualIncomeCents = 0;
  let nonRegistrationExpectedIncome = 0;

  for (const line of lines) {
    if (line.kind === "expense") {
      expectedExpenseCents += line.expectedCents;
      actualExpenseCents += line.actualCents ?? 0;
    } else {
      expectedIncomeCents += line.expectedCents;
      actualIncomeCents += line.actualCents ?? 0;
      if (line.category !== "inscripciones") {
        nonRegistrationExpectedIncome += line.expectedCents;
      }
    }
  }

  const uncovered = Math.max(
    0,
    expectedExpenseCents - nonRegistrationExpectedIncome,
  );
  const breakEvenCompetitors =
    feeCentsPerCompetitor > 0
      ? Math.ceil(uncovered / feeCentsPerCompetitor)
      : null;

  return {
    expectedExpenseCents,
    expectedIncomeCents,
    expectedNetCents: expectedIncomeCents - expectedExpenseCents,
    actualExpenseCents,
    actualIncomeCents,
    actualNetCents: actualIncomeCents - actualExpenseCents,
    breakEvenCompetitors,
  };
}

async function loadLines(dbx: DbOrTx, budgetId: number) {
  return dbx
    .select()
    .from(competitionBudgetLines)
    .where(eq(competitionBudgetLines.budgetId, budgetId))
    .orderBy(
      asc(competitionBudgetLines.sortOrder),
      asc(competitionBudgetLines.id),
    );
}

async function loadSponsors(dbx: DbOrTx, competitionId: number) {
  return dbx
    .select()
    .from(competitionSponsors)
    .where(eq(competitionSponsors.competitionId, competitionId))
    .orderBy(asc(competitionSponsors.name));
}

function seedLineRows(budgetId: number, usesStripe: boolean) {
  const rows: (typeof competitionBudgetLines.$inferInsert)[] = [];
  let sortOrder = 0;
  for (const category of DEFAULT_EXPENSE_CATEGORIES) {
    rows.push({
      budgetId,
      kind: "expense",
      category,
      label: BUDGET_LINE_CATEGORY_LABELS[category],
      expectedCents: 0,
      isSystem: false,
      sortOrder: sortOrder++,
    });
  }
  for (const category of ALWAYS_SYSTEM_FEE_CATEGORIES) {
    rows.push({
      budgetId,
      kind: "expense",
      category,
      label: BUDGET_LINE_CATEGORY_LABELS[category],
      expectedCents: 0,
      isSystem: true,
      sortOrder: sortOrder++,
    });
  }
  if (usesStripe) {
    rows.push({
      budgetId,
      kind: "expense",
      category: STRIPE_FEE_CATEGORY,
      label: BUDGET_LINE_CATEGORY_LABELS.comision_stripe,
      expectedCents: 0,
      isSystem: true,
      sortOrder: sortOrder++,
    });
  }
  rows.push({
    budgetId,
    kind: "income",
    category: "inscripciones",
    label: BUDGET_LINE_CATEGORY_LABELS.inscripciones,
    expectedCents: 0,
    isSystem: true,
    sortOrder: sortOrder++,
  });
  return rows;
}

export function duesSystemLabel(
  category: "cuota_wca" | "cuota_ams",
  waived: boolean,
) {
  const base = BUDGET_LINE_CATEGORY_LABELS[category];
  return waived ? `${base} (condonada)` : base;
}

/** Amount for AMS (or legacy shared) system line after optional waiver. */
export function systemDuesAmountCents(opts: {
  waived: boolean;
  feePerCompetitorCents: number;
  count: number;
}) {
  return opts.waived
    ? 0
    : duesCents(opts.feePerCompetitorCents, opts.count);
}

/** MXN estimate for Cuota WCA after optional waiver (Band 2 × FX). */
export function systemWcaDuesEstimatedMxnCents(opts: {
  waived: boolean;
  feeMxnCents: number;
  count: number;
  mxnPerUsd: number;
}) {
  if (opts.waived) return 0;
  return wcaDuesEstimatedMxnCents(
    wcaDuesUsdCents({
      feeMxnCents: opts.feeMxnCents,
      count: opts.count,
      mxnPerUsd: opts.mxnPerUsd,
    }),
    opts.mxnPerUsd,
  );
}

/** Insert missing always-on system lines; add/remove Stripe line from usesStripe. */
async function ensureMissingSystemLines(
  dbx: DbOrTx,
  budget: CompetitionBudget,
  lines: CompetitionBudgetLine[],
) {
  const present = new Set(
    lines.filter((line) => line.isSystem).map((line) => line.category),
  );
  const maxSort = Math.max(0, ...lines.map((line) => line.sortOrder));
  const toInsert: (typeof competitionBudgetLines.$inferInsert)[] = [];
  let sortOrder = maxSort + 1;

  for (const category of ALWAYS_SYSTEM_FEE_CATEGORIES) {
    if (present.has(category)) continue;
    toInsert.push({
      budgetId: budget.id,
      kind: "expense",
      category,
      label: BUDGET_LINE_CATEGORY_LABELS[category],
      expectedCents: 0,
      isSystem: true,
      sortOrder: sortOrder++,
    });
  }
  if (budget.usesStripe && !present.has(STRIPE_FEE_CATEGORY)) {
    toInsert.push({
      budgetId: budget.id,
      kind: "expense",
      category: STRIPE_FEE_CATEGORY,
      label: BUDGET_LINE_CATEGORY_LABELS.comision_stripe,
      expectedCents: 0,
      isSystem: true,
      sortOrder: sortOrder++,
    });
  }
  if (!present.has("inscripciones")) {
    toInsert.push({
      budgetId: budget.id,
      kind: "income",
      category: "inscripciones",
      label: BUDGET_LINE_CATEGORY_LABELS.inscripciones,
      expectedCents: 0,
      isSystem: true,
      sortOrder: sortOrder++,
    });
  }

  let nextLines = lines;
  if (toInsert.length > 0) {
    await dbx.insert(competitionBudgetLines).values(toInsert);
    nextLines = await loadLines(dbx, budget.id);
  }

  if (!budget.usesStripe) {
    const stripeLines = nextLines.filter(
      (line) => line.isSystem && line.category === STRIPE_FEE_CATEGORY,
    );
    if (stripeLines.length > 0) {
      await dbx.delete(competitionBudgetLines).where(
        inArray(
          competitionBudgetLines.id,
          stripeLines.map((line) => line.id),
        ),
      );
      nextLines = await loadLines(dbx, budget.id);
    }
  }

  return nextLines;
}

async function syncSystemLines(
  dbx: DbOrTx,
  budget: CompetitionBudget,
  lines: CompetitionBudgetLine[],
  fx: UsdMxnRate,
) {
  const planCount = budget.expectedCompetitorCount;
  const fee = budget.proposedRegistrationFeeCents;
  const registrationExpected = fee * planCount;
  const hasActualRevenue = budget.registrationRevenueCents != null;
  const registrationActual =
    budget.registrationRevenueCents ?? registrationExpected;

  const actualPaying =
    budget.payingCompetitorCount ?? budget.expectedCompetitorCount;
  const actualDuesCount = actualDuesCompetitorCount(budget);
  const refundedCharges = Math.max(0, budget.refundedStripeChargeCount);
  const stripeChargeCount = actualPaying + refundedCharges;
  const stripeGrossActual =
    registrationActual + refundedCharges * fee;

  const stripeExpected = budget.usesStripe
    ? stripeFeeCents(registrationExpected, planCount)
    : 0;
  const stripeActual = budget.usesStripe
    ? stripeFeeCents(stripeGrossActual, stripeChargeCount)
    : 0;

  const updates: Promise<unknown>[] = [];
  for (const line of lines) {
    if (!line.isSystem) continue;
    if (line.category === "cuota_wca" || line.category === "cuota_ams") {
      const waived =
        line.category === "cuota_wca"
          ? budget.waiveWcaDues
          : budget.waiveAmsDues;
      const isWca = line.category === WCA_DUES_CATEGORY;
      const expectedCents = isWca
        ? systemWcaDuesEstimatedMxnCents({
            waived,
            feeMxnCents: fee,
            count: planCount,
            mxnPerUsd: fx.mxnPerUsd,
          })
        : systemDuesAmountCents({
            waived,
            feePerCompetitorCents: fee,
            count: planCount,
          });
      const formulaActual = isWca
        ? systemWcaDuesEstimatedMxnCents({
            waived,
            feeMxnCents: fee,
            count: actualDuesCount,
            mxnPerUsd: fx.mxnPerUsd,
          })
        : systemDuesAmountCents({
            waived,
            feePerCompetitorCents: fee,
            count: actualDuesCount,
          });
      const actualCents = !hasActualRevenue
        ? null
        : isWca && !waived
          ? (budget.wcaDuesOverrideActualCents ?? formulaActual)
          : formulaActual;
      updates.push(
        dbx
          .update(competitionBudgetLines)
          .set({
            label: duesSystemLabel(line.category, waived),
            expectedCents,
            actualCents,
            receiptStatus: "in_drive",
            updatedAt: new Date(),
          })
          .where(eq(competitionBudgetLines.id, line.id)),
      );
    } else if (line.category === "comision_stripe") {
      const stripeActualCents = hasActualRevenue
        ? (budget.stripeFeeOverrideActualCents ?? stripeActual)
        : null;
      updates.push(
        dbx
          .update(competitionBudgetLines)
          .set({
            label: BUDGET_LINE_CATEGORY_LABELS.comision_stripe,
            expectedCents: stripeExpected,
            actualCents: stripeActualCents,
            receiptStatus: "in_drive",
            updatedAt: new Date(),
          })
          .where(eq(competitionBudgetLines.id, line.id)),
      );
    } else if (line.category === "inscripciones") {
      updates.push(
        dbx
          .update(competitionBudgetLines)
          .set({
            expectedCents: registrationExpected,
            actualCents: budget.registrationRevenueCents,
            updatedAt: new Date(),
          })
          .where(eq(competitionBudgetLines.id, line.id)),
      );
    }
  }
  await Promise.all(updates);
}

/** Create budget + default lines if missing; always returns the sheet. */
export async function ensureCompetitionBudget(
  dbx: DbOrTx,
  competitionId: number,
): Promise<CompetitionBudgetSheet> {
  const competition = await dbx.query.competitions.findFirst({
    where: eq(competitions.id, competitionId),
    columns: { id: true, name: true, city: true, capacity: true },
  });
  if (!competition) throw new BudgetError("Competencia no encontrada");

  let budget = await dbx.query.competitionBudgets.findFirst({
    where: eq(competitionBudgets.competitionId, competitionId),
  });

  if (!budget) {
    const [created] = await dbx
      .insert(competitionBudgets)
      .values({
        competitionId,
        expectedCompetitorCount: competition.capacity,
      })
      .returning();
    budget = created!;
    await dbx
      .insert(competitionBudgetLines)
      .values(seedLineRows(budget.id, budget.usesStripe));
  }

  const syncPayingCount = PAYING_COUNT_SYNC_STATUSES.includes(budget.status);
  const refreshed = await refreshBudgetUsesStripeFromWca(dbx, competitionId, {
    syncPayingCount,
  });
  if (refreshed != null) {
    budget = {
      ...budget,
      usesStripe: refreshed.usesStripe,
      usesStripeFromWca: true,
      onTheSpotRegistration: refreshed.onTheSpotRegistration,
      ...(refreshed.payingCompetitorCount != null
        ? { payingCompetitorCount: refreshed.payingCompetitorCount }
        : {}),
      ...(refreshed.acceptedCompetitorCount != null
        ? { acceptedCompetitorCount: refreshed.acceptedCompetitorCount }
        : {}),
      ...(refreshed.participatingCompetitorCount !== undefined
        ? {
            participatingCompetitorCount:
              refreshed.participatingCompetitorCount,
          }
        : {}),
    };
  }

  let lines = await loadLines(dbx, budget.id);
  lines = await ensureMissingSystemLines(dbx, budget, lines);
  const fx = await getUsdMxnRate();
  await syncSystemLines(dbx, budget, lines, fx);
  lines = await loadLines(dbx, budget.id);
  const sponsors = await loadSponsors(dbx, competitionId);
  const summary = summarizeBudgetLines(
    lines,
    budget.proposedRegistrationFeeCents,
  );
  const wcaDuesEstimate = buildWcaDuesEstimate({
    feeMxnCents: budget.proposedRegistrationFeeCents,
    planCount: budget.expectedCompetitorCount,
    actualCount: actualDuesCompetitorCount(budget),
    rate: fx,
    waived: budget.waiveWcaDues,
  });

  return { competition, budget, lines, sponsors, summary, wcaDuesEstimate };
}

export async function getCompetitionBudgetSheet(
  dbx: DbOrTx,
  competitionId: number,
): Promise<CompetitionBudgetSheet | null> {
  const existing = await dbx.query.competitionBudgets.findFirst({
    where: eq(competitionBudgets.competitionId, competitionId),
    columns: { id: true },
  });
  if (!existing) return null;
  return ensureCompetitionBudget(dbx, competitionId);
}

function requirePlanEditable(status: BudgetStatus) {
  if (!PLAN_EDITABLE_STATUSES.includes(status)) {
    throw new BudgetError(
      "El presupuesto ya no se puede editar en esta etapa",
    );
  }
}

function requireActualsEditable(status: BudgetStatus, stage: "mid" | "final") {
  if (status !== ACTUALS_EDITABLE_STATUS_BY_STAGE[stage]) {
    throw new BudgetError(
      "Los costos reales no se pueden editar en esta etapa",
    );
  }
}

export async function updateBudgetPlan(
  dbx: DbOrTx,
  input: {
    competitionId: number;
    proposedRegistrationFeeCents: number;
    expectedCompetitorCount: number;
    lines: BudgetLineInput[];
  },
) {
  assertNonNegativeCents(
    input.proposedRegistrationFeeCents,
    "Cuota de inscripción",
  );
  if (
    !Number.isInteger(input.expectedCompetitorCount) ||
    input.expectedCompetitorCount < 0
  ) {
    throw new BudgetError("Número de competidores inválido");
  }

  const sheet = await ensureCompetitionBudget(dbx, input.competitionId);
  requirePlanEditable(sheet.budget.status);

  const existingById = new Map(sheet.lines.map((line) => [line.id, line]));
  const keptIds = new Set<number>();

  for (const line of input.lines) {
    assertNonNegativeCents(line.expectedCents, "Monto esperado");
    const expectedQuantity = normalizeOptionalQuantity(
      line.expectedQuantity,
      "Cantidad esperada",
    );
    const expectedUnitCents = normalizeOptionalUnitCents(
      line.expectedUnitCents,
      "Precio unitario esperado",
    );
    const expectedCents = resolveLineTotalCents({
      quantity: expectedQuantity,
      unitCents: expectedUnitCents,
      fallbackCents: line.expectedCents,
    });
    assertNonNegativeCents(expectedCents, "Monto esperado");
    const label = line.label.trim() || BUDGET_LINE_CATEGORY_LABELS[line.category];
    if (line.id) {
      const existing = existingById.get(line.id);
      if (!existing) throw new BudgetError("Renglón no encontrado");
      if (
        existing.isSystem ||
        existing.sponsorId != null ||
        existing.equipmentAcquisitionId != null
      ) {
        keptIds.add(line.id);
        continue;
      }
      keptIds.add(line.id);
      await dbx
        .update(competitionBudgetLines)
        .set({
          kind: line.kind,
          category: line.category,
          label,
          expectedCents,
          expectedQuantity,
          expectedUnitCents,
          notes: line.notes?.trim() || null,
          updatedAt: new Date(),
        })
        .where(eq(competitionBudgetLines.id, line.id));
    } else {
      const maxSort = Math.max(0, ...sheet.lines.map((l) => l.sortOrder));
      const [created] = await dbx
        .insert(competitionBudgetLines)
        .values({
          budgetId: sheet.budget.id,
          kind: line.kind,
          category: line.category,
          label,
          expectedCents,
          expectedQuantity,
          expectedUnitCents,
          notes: line.notes?.trim() || null,
          spendStatus: "none",
          sortOrder: maxSort + 1 + keptIds.size,
        })
        .returning();
      keptIds.add(created!.id);
    }
  }

  const toDelete = sheet.lines.filter(
    (line) =>
      !line.isSystem &&
      line.sponsorId == null &&
      line.equipmentAcquisitionId == null &&
      !keptIds.has(line.id),
  );
  if (toDelete.length > 0) {
    await dbx.delete(competitionBudgetLines).where(
      inArray(
        competitionBudgetLines.id,
        toDelete.map((line) => line.id),
      ),
    );
  }

  await dbx
    .update(competitionBudgets)
    .set({
      proposedRegistrationFeeCents: input.proposedRegistrationFeeCents,
      expectedCompetitorCount: input.expectedCompetitorCount,
      status: "draft",
      updatedAt: new Date(),
    })
    .where(eq(competitionBudgets.id, sheet.budget.id));

  return ensureCompetitionBudget(dbx, input.competitionId);
}

export async function updateBudgetActuals(
  dbx: DbOrTx,
  input: {
    competitionId: number;
    registrationRevenueCents: number;
    refundedStripeChargeCount?: number;
    /** null clears the override; undefined leaves it unchanged. */
    stripeFeeOverrideActualCents?: number | null;
    /**
     * Delegate-only Cuota WCA actual override. null clears; undefined leaves
     * unchanged. Ignored unless `allowWcaDuesOverride` is true.
     */
    wcaDuesOverrideActualCents?: number | null;
    /** Required true for a non-undefined `wcaDuesOverrideActualCents`. */
    allowWcaDuesOverride?: boolean;
    remanenteNote?: string | null;
    /** Informe final only: whether competitors registered on the spot. */
    hadOnTheSpotRegistrations?: boolean;
    onTheSpotCompetitorCount?: number | null;
    onTheSpotRevenueCents?: number | null;
    /** Stage being edited; only editable before sending or after a return. */
    stage: "mid" | "final";
    lines: {
      id: number;
      /** Only applied to lines added during an actuals stage (expected 0). */
      label?: string;
      actualCents: number;
      actualQuantity?: number | null;
      actualUnitCents?: number | null;
      receiptStatus: BudgetReceiptStatus;
      receiptMissingReason?: string | null;
      notes?: string | null;
    }[];
    /** Expenses/income added by organizers while reporting actuals. */
    newLines?: {
      kind: "expense" | "income";
      label: string;
      actualCents: number;
      actualQuantity?: number | null;
      actualUnitCents?: number | null;
      receiptStatus: BudgetReceiptStatus;
      receiptMissingReason?: string | null;
      notes?: string | null;
    }[];
  },
) {
  assertNonNegativeCents(input.registrationRevenueCents, "Ingresos de inscripción");
  const sheet = await ensureCompetitionBudget(dbx, input.competitionId);
  requireActualsEditable(sheet.budget.status, input.stage);

  let hadOnTheSpotRegistrations = sheet.budget.hadOnTheSpotRegistrations;
  let onTheSpotCompetitorCount = sheet.budget.onTheSpotCompetitorCount;
  let onTheSpotRevenueCents = sheet.budget.onTheSpotRevenueCents;
  if (input.stage === "final" && input.hadOnTheSpotRegistrations !== undefined) {
    hadOnTheSpotRegistrations = input.hadOnTheSpotRegistrations;
    if (hadOnTheSpotRegistrations) {
      if (
        input.onTheSpotCompetitorCount == null ||
        !Number.isInteger(input.onTheSpotCompetitorCount) ||
        input.onTheSpotCompetitorCount < 1
      ) {
        throw new BudgetError("Número de inscritos en el lugar inválido");
      }
      if (input.onTheSpotRevenueCents == null) {
        throw new BudgetError("Captura los ingresos de inscripciones en el lugar");
      }
      assertNonNegativeCents(
        input.onTheSpotRevenueCents,
        "Ingresos de inscripciones en el lugar",
      );
      onTheSpotCompetitorCount = input.onTheSpotCompetitorCount;
      onTheSpotRevenueCents = input.onTheSpotRevenueCents;
    } else {
      onTheSpotCompetitorCount = null;
      onTheSpotRevenueCents = null;
    }
  }

  const refundedStripeChargeCount =
    input.refundedStripeChargeCount !== undefined
      ? input.refundedStripeChargeCount
      : sheet.budget.refundedStripeChargeCount;
  if (
    !Number.isInteger(refundedStripeChargeCount) ||
    refundedStripeChargeCount < 0
  ) {
    throw new BudgetError("Cargos Stripe reembolsados inválidos");
  }

  let stripeFeeOverrideActualCents =
    sheet.budget.stripeFeeOverrideActualCents ?? null;
  if (input.stripeFeeOverrideActualCents !== undefined) {
    if (input.stripeFeeOverrideActualCents === null) {
      stripeFeeOverrideActualCents = null;
    } else {
      assertNonNegativeCents(
        input.stripeFeeOverrideActualCents,
        "Comisión Stripe",
      );
      stripeFeeOverrideActualCents = input.stripeFeeOverrideActualCents;
    }
  }

  let wcaDuesOverrideActualCents =
    sheet.budget.wcaDuesOverrideActualCents ?? null;
  if (input.allowWcaDuesOverride) {
    if (input.wcaDuesOverrideActualCents !== undefined) {
      if (input.wcaDuesOverrideActualCents === null) {
        wcaDuesOverrideActualCents = null;
      } else {
        assertNonNegativeCents(
          input.wcaDuesOverrideActualCents,
          "Cuota WCA",
        );
        wcaDuesOverrideActualCents = input.wcaDuesOverrideActualCents;
      }
    }
  }

  const byId = new Map(sheet.lines.map((line) => [line.id, line]));
  for (const line of input.lines) {
    const existing = byId.get(line.id);
    if (!existing) throw new BudgetError("Renglón no encontrado");
    if (existing.isSystem) {
      // Comisión Stripe actual is editable; store as override so sync keeps it.
      if (
        existing.category === STRIPE_FEE_CATEGORY &&
        input.stripeFeeOverrideActualCents === undefined
      ) {
        assertNonNegativeCents(line.actualCents, "Comisión Stripe");
        stripeFeeOverrideActualCents = line.actualCents;
      }
      // Cuota WCA actual: delegate-only override via allowWcaDuesOverride.
      if (
        input.allowWcaDuesOverride &&
        existing.category === WCA_DUES_CATEGORY &&
        input.wcaDuesOverrideActualCents === undefined
      ) {
        assertNonNegativeCents(line.actualCents, "Cuota WCA");
        wcaDuesOverrideActualCents = line.actualCents;
      }
      continue;
    }
    const actualQuantity = normalizeOptionalQuantity(
      line.actualQuantity,
      "Cantidad real",
    );
    const actualUnitCents = normalizeOptionalUnitCents(
      line.actualUnitCents,
      "Precio unitario real",
    );
    const actualCents = resolveLineTotalCents({
      quantity: actualQuantity,
      unitCents: actualUnitCents,
      fallbackCents: line.actualCents,
    });
    assertNonNegativeCents(actualCents, "Monto real");
    if (
      line.receiptStatus === "missing_reason" &&
      !line.receiptMissingReason?.trim()
    ) {
      throw new BudgetError(
        "Indica el motivo si no hay comprobante para un gasto",
      );
    }
    const addedInActuals =
      existing.expectedCents === 0 &&
      existing.sponsorId == null &&
      existing.equipmentAcquisitionId == null;
    await dbx
      .update(competitionBudgetLines)
      .set({
        ...(addedInActuals && line.label?.trim()
          ? { label: line.label.trim() }
          : {}),
        actualCents,
        actualQuantity,
        actualUnitCents,
        receiptStatus: line.receiptStatus,
        receiptMissingReason:
          line.receiptStatus === "missing_reason"
            ? line.receiptMissingReason?.trim() || null
            : null,
        notes: line.notes?.trim() || existing.notes,
        updatedAt: new Date(),
      })
      .where(eq(competitionBudgetLines.id, line.id));
  }

  let nextSort = Math.max(0, ...sheet.lines.map((l) => l.sortOrder));
  for (const line of input.newLines ?? []) {
    const label = line.label.trim();
    if (!label) throw new BudgetError("Escribe la etiqueta del nuevo renglón");
    const actualQuantity = normalizeOptionalQuantity(
      line.actualQuantity,
      "Cantidad real",
    );
    const actualUnitCents = normalizeOptionalUnitCents(
      line.actualUnitCents,
      "Precio unitario real",
    );
    const actualCents = resolveLineTotalCents({
      quantity: actualQuantity,
      unitCents: actualUnitCents,
      fallbackCents: line.actualCents,
    });
    assertNonNegativeCents(actualCents, "Monto real");
    const receiptStatus: BudgetReceiptStatus =
      line.kind === "income" ? "pending" : line.receiptStatus;
    if (
      receiptStatus === "missing_reason" &&
      !line.receiptMissingReason?.trim()
    ) {
      throw new BudgetError(
        "Indica el motivo si no hay comprobante para un gasto",
      );
    }
    nextSort += 1;
    await dbx.insert(competitionBudgetLines).values({
      budgetId: sheet.budget.id,
      kind: line.kind,
      category: "otros",
      label,
      expectedCents: 0,
      actualCents,
      actualQuantity,
      actualUnitCents,
      spendStatus: "none",
      receiptStatus,
      receiptMissingReason:
        receiptStatus === "missing_reason"
          ? line.receiptMissingReason?.trim() || null
          : null,
      notes: line.notes?.trim() || null,
      sortOrder: nextSort,
    });
  }

  await dbx
    .update(competitionBudgets)
    .set({
      registrationRevenueCents: input.registrationRevenueCents,
      refundedStripeChargeCount,
      stripeFeeOverrideActualCents,
      ...(input.allowWcaDuesOverride
        ? { wcaDuesOverrideActualCents }
        : {}),
      remanenteNote:
        input.remanenteNote !== undefined
          ? input.remanenteNote?.trim() || null
          : sheet.budget.remanenteNote,
      ...(input.stage === "final" && input.hadOnTheSpotRegistrations !== undefined
        ? {
            hadOnTheSpotRegistrations,
            onTheSpotCompetitorCount,
            onTheSpotRevenueCents,
          }
        : {}),
      updatedAt: new Date(),
    })
    .where(eq(competitionBudgets.id, sheet.budget.id));

  return ensureCompetitionBudget(dbx, input.competitionId);
}

export async function setBudgetDriveUrls(
  dbx: DbOrTx,
  input: {
    competitionId: number;
    receiptsDriveUrl?: string | null;
    spreadsheetUrl?: string | null;
  },
) {
  const sheet = await ensureCompetitionBudget(dbx, input.competitionId);
  const receiptsDriveUrl =
    input.receiptsDriveUrl !== undefined
      ? input.receiptsDriveUrl?.trim() || null
      : sheet.budget.receiptsDriveUrl;
  const spreadsheetUrl =
    input.spreadsheetUrl !== undefined
      ? input.spreadsheetUrl?.trim() || null
      : sheet.budget.spreadsheetUrl;

  if (receiptsDriveUrl && !/^https?:\/\//i.test(receiptsDriveUrl)) {
    throw new BudgetError("La URL de la carpeta de Drive no es válida");
  }
  if (spreadsheetUrl && !/^https?:\/\//i.test(spreadsheetUrl)) {
    throw new BudgetError("La URL del Excel no es válida");
  }

  await dbx
    .update(competitionBudgets)
    .set({
      receiptsDriveUrl,
      spreadsheetUrl,
      updatedAt: new Date(),
    })
    .where(eq(competitionBudgets.id, sheet.budget.id));

  return ensureCompetitionBudget(dbx, input.competitionId);
}

function assertReceiptsReady(sheet: CompetitionBudgetSheet) {
  if (!sheet.budget.receiptsDriveUrl?.trim()) {
    throw new BudgetError(
      "Falta la carpeta de Drive de comprobantes (el delegado debe pegar el enlace)",
    );
  }
  for (const line of sheet.lines) {
    if (line.kind !== "expense") continue;
    if (line.isSystem) continue;
    if ((line.actualCents ?? 0) <= 0) continue;
    if (line.receiptStatus === "pending") {
      throw new BudgetError(
        `Marca el comprobante de «${line.label}» (en Drive o sin comprobante)`,
      );
    }
    if (
      line.receiptStatus === "missing_reason" &&
      !line.receiptMissingReason?.trim()
    ) {
      throw new BudgetError(
        `Indica el motivo sin comprobante para «${line.label}»`,
      );
    }
  }
}

export async function submitBudgetStage(
  dbx: DbOrTx,
  input: {
    competitionId: number;
    stage: "plan" | "mid" | "final";
    actorUserId: string;
  },
) {
  const sheet = await ensureCompetitionBudget(dbx, input.competitionId);
  const now = new Date();

  if (input.stage === "plan") {
    if (sheet.budget.status !== "draft") {
      throw new BudgetError("El presupuesto ya fue enviado o avanzó de etapa");
    }
    if (sheet.budget.proposedRegistrationFeeCents <= 0) {
      throw new BudgetError("Define la cuota de inscripción propuesta");
    }
    await dbx
      .update(competitionBudgets)
      .set({
        status: "plan_submitted",
        planSubmittedByUserId: input.actorUserId,
        planSubmittedAt: now,
        reviewNote: null,
        updatedAt: now,
      })
      .where(eq(competitionBudgets.id, sheet.budget.id));
  } else if (input.stage === "mid") {
    if (sheet.budget.status !== "plan_approved") {
      throw new BudgetError(
        "El presupuesto debe estar aprobado antes del primer avance",
      );
    }
    if (sheet.budget.registrationRevenueCents == null) {
      throw new BudgetError("Captura los ingresos de inscripción recaudados");
    }
    assertReceiptsReady(sheet);
    await dbx
      .update(competitionBudgets)
      .set({
        status: "mid_submitted",
        midSubmittedByUserId: input.actorUserId,
        midSubmittedAt: now,
        reviewNote: null,
        updatedAt: now,
      })
      .where(eq(competitionBudgets.id, sheet.budget.id));
  } else {
    if (sheet.budget.status !== "mid_approved") {
      throw new BudgetError(
        "El primer avance debe estar aprobado antes del informe final",
      );
    }
    assertReceiptsReady(sheet);
    if (sheet.budget.hadOnTheSpotRegistrations == null) {
      throw new BudgetError("Indica si hubo inscripciones en el lugar");
    }
    if (
      sheet.budget.hadOnTheSpotRegistrations &&
      (sheet.budget.onTheSpotCompetitorCount == null ||
        sheet.budget.onTheSpotRevenueCents == null)
    ) {
      throw new BudgetError(
        "Captura las inscripciones en el lugar y sus ingresos",
      );
    }
    await dbx
      .update(competitionBudgets)
      .set({
        status: "final_submitted",
        finalSubmittedByUserId: input.actorUserId,
        finalSubmittedAt: now,
        reviewNote: null,
        updatedAt: now,
      })
      .where(eq(competitionBudgets.id, sheet.budget.id));
  }

  return ensureCompetitionBudget(dbx, input.competitionId);
}

export async function decideBudgetStage(
  dbx: DbOrTx,
  input: {
    competitionId: number;
    stage: "plan" | "mid" | "final";
    decision: "approved" | "rejected";
    actorUserId: string;
    remanenteDecision?: string | null;
    reviewNote?: string | null;
  },
) {
  const sheet = await ensureCompetitionBudget(dbx, input.competitionId);
  const now = new Date();
  const reviewNote = input.reviewNote?.trim() || null;

  if (input.decision === "rejected" && !reviewNote) {
    throw new BudgetError(
      "Escribe el motivo al devolver el presupuesto a los organizadores",
    );
  }

  if (input.stage === "plan") {
    if (sheet.budget.status !== "plan_submitted") {
      throw new BudgetError("No hay un presupuesto pendiente de aprobación");
    }
    if (input.decision === "rejected") {
      await dbx
        .update(competitionBudgets)
        .set({
          status: "draft",
          planSubmittedByUserId: null,
          planSubmittedAt: null,
          reviewNote,
          updatedAt: now,
        })
        .where(eq(competitionBudgets.id, sheet.budget.id));
    } else {
      if (!sheet.budget.receiptsDriveUrl?.trim()) {
        throw new BudgetError(
          "Pega la URL de la carpeta de Drive de comprobantes antes de aprobar",
        );
      }
      await dbx
        .update(competitionBudgets)
        .set({
          status: "plan_approved",
          planApprovedByUserId: input.actorUserId,
          planApprovedAt: now,
          reviewNote: null,
          updatedAt: now,
        })
        .where(eq(competitionBudgets.id, sheet.budget.id));
    }
  } else if (input.stage === "mid") {
    if (sheet.budget.status !== "mid_submitted") {
      throw new BudgetError("No hay un primer avance pendiente de aprobación");
    }
    if (input.decision === "rejected") {
      await dbx
        .update(competitionBudgets)
        .set({
          status: "plan_approved",
          midSubmittedByUserId: null,
          midSubmittedAt: null,
          reviewNote,
          updatedAt: now,
        })
        .where(eq(competitionBudgets.id, sheet.budget.id));
    } else {
      await dbx
        .update(competitionBudgets)
        .set({
          status: "mid_approved",
          midApprovedByUserId: input.actorUserId,
          midApprovedAt: now,
          reviewNote: null,
          updatedAt: now,
        })
        .where(eq(competitionBudgets.id, sheet.budget.id));
    }
  } else {
    if (sheet.budget.status !== "final_submitted") {
      throw new BudgetError("No hay un informe final pendiente de cierre");
    }
    if (input.decision === "rejected") {
      await dbx
        .update(competitionBudgets)
        .set({
          status: "mid_approved",
          finalSubmittedByUserId: null,
          finalSubmittedAt: null,
          reviewNote,
          updatedAt: now,
        })
        .where(eq(competitionBudgets.id, sheet.budget.id));
    } else {
      await dbx
        .update(competitionBudgets)
        .set({
          status: "closed",
          closedByUserId: input.actorUserId,
          closedAt: now,
          remanenteDecision:
            input.remanenteDecision?.trim() || sheet.budget.remanenteDecision,
          reviewNote: null,
          updatedAt: now,
        })
        .where(eq(competitionBudgets.id, sheet.budget.id));
    }
  }

  return ensureCompetitionBudget(dbx, input.competitionId);
}

export function buildReopenClosedBudgetPatch(
  status: BudgetStatus,
  reviewNote: string | null | undefined,
  now = new Date(),
) {
  const trimmedNote = reviewNote?.trim() || null;
  if (!trimmedNote) {
    throw new BudgetError(
      "Escribe el motivo para reabrir el informe final",
    );
  }
  if (status !== "closed") {
    throw new BudgetError(
      "Solo se puede reabrir un presupuesto que esté cerrado",
    );
  }
  return {
    status: "mid_approved" as const,
    closedByUserId: null,
    closedAt: null,
    finalSubmittedByUserId: null,
    finalSubmittedAt: null,
    reviewNote: trimmedNote,
    updatedAt: now,
  };
}

export async function reopenClosedBudget(
  dbx: DbOrTx,
  input: {
    competitionId: number;
    actorUserId: string;
    reviewNote: string;
  },
) {
  const sheet = await ensureCompetitionBudget(dbx, input.competitionId);
  const patch = buildReopenClosedBudgetPatch(
    sheet.budget.status,
    input.reviewNote,
  );

  await dbx
    .update(competitionBudgets)
    .set(patch)
    .where(eq(competitionBudgets.id, sheet.budget.id));

  return ensureCompetitionBudget(dbx, input.competitionId);
}

async function syncCashSponsorBudgetLine(
  dbx: DbOrTx,
  input: {
    competitionId: number;
    sponsorId: number;
    name: string;
    type: SponsorType;
    amountCents: number | null;
  },
) {
  const sheet = await ensureCompetitionBudget(dbx, input.competitionId);
  const existing = sheet.lines.find((line) => line.sponsorId === input.sponsorId);
  const shouldHaveLine =
    input.type === "cash" &&
    input.amountCents != null &&
    input.amountCents > 0;

  if (!shouldHaveLine) {
    if (existing) {
      await dbx
        .delete(competitionBudgetLines)
        .where(eq(competitionBudgetLines.id, existing.id));
    }
    return;
  }

  requirePlanEditable(sheet.budget.status);

  if (existing) {
    await dbx
      .update(competitionBudgetLines)
      .set({
        label: input.name,
        expectedCents: input.amountCents!,
        kind: "income",
        category: "patrocinio_efectivo",
        updatedAt: new Date(),
      })
      .where(eq(competitionBudgetLines.id, existing.id));
    return;
  }

  const maxSort = Math.max(0, ...sheet.lines.map((line) => line.sortOrder));
  await dbx.insert(competitionBudgetLines).values({
    budgetId: sheet.budget.id,
    kind: "income",
    category: "patrocinio_efectivo",
    label: input.name,
    expectedCents: input.amountCents!,
    isSystem: false,
    sponsorId: input.sponsorId,
    spendStatus: "none",
    sortOrder: maxSort + 1,
  });
}

export async function upsertCompetitionSponsor(
  dbx: DbOrTx,
  input: {
    competitionId: number;
    sponsorId?: number;
    name: string;
    type: SponsorType;
    amountCents?: number | null;
    conditions?: string | null;
    logoUrl?: string | null;
    actorUserId: string;
  },
) {
  const name = input.name.trim().replace(/\s+/g, " ");
  if (!name) throw new BudgetError("Escribe el nombre del patrocinador");
  if (name.length > 160) {
    throw new BudgetError("El nombre del patrocinador es demasiado largo");
  }
  const amountCents = input.amountCents ?? null;
  if (input.type === "cash") {
    if (amountCents == null || amountCents <= 0) {
      throw new BudgetError(
        "Indica el monto en efectivo; se suma al presupuesto como ingreso",
      );
    }
    assertNonNegativeCents(amountCents, "Monto del patrocinio");
  } else if (amountCents != null) {
    assertNonNegativeCents(amountCents, "Monto del patrocinio");
  }
  if (input.logoUrl && !/^https?:\/\//i.test(input.logoUrl)) {
    throw new BudgetError("La URL del logo no es válida");
  }

  await ensureCompetitionBudget(dbx, input.competitionId);

  let sponsorId = input.sponsorId;
  if (sponsorId) {
    const updated = await dbx
      .update(competitionSponsors)
      .set({
        name,
        type: input.type,
        amountCents,
        conditions: input.conditions?.trim() || null,
        logoUrl: input.logoUrl?.trim() || null,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(competitionSponsors.id, sponsorId),
          eq(competitionSponsors.competitionId, input.competitionId),
        ),
      )
      .returning({ id: competitionSponsors.id });
    if (updated.length === 0) {
      throw new BudgetError("Patrocinador no encontrado");
    }
  } else {
    const [created] = await dbx
      .insert(competitionSponsors)
      .values({
        competitionId: input.competitionId,
        name,
        type: input.type,
        amountCents,
        conditions: input.conditions?.trim() || null,
        logoUrl: input.logoUrl?.trim() || null,
        createdByUserId: input.actorUserId,
      })
      .returning({ id: competitionSponsors.id });
    sponsorId = created!.id;
  }

  await syncCashSponsorBudgetLine(dbx, {
    competitionId: input.competitionId,
    sponsorId,
    name,
    type: input.type,
    amountCents,
  });

  return ensureCompetitionBudget(dbx, input.competitionId);
}

export async function removeCompetitionSponsor(
  dbx: DbOrTx,
  input: { competitionId: number; sponsorId: number },
) {
  const sheet = await ensureCompetitionBudget(dbx, input.competitionId);
  const linked = sheet.lines.find((line) => line.sponsorId === input.sponsorId);
  if (linked) {
    requirePlanEditable(sheet.budget.status);
  }

  await dbx
    .delete(competitionSponsors)
    .where(
      and(
        eq(competitionSponsors.id, input.sponsorId),
        eq(competitionSponsors.competitionId, input.competitionId),
      ),
    );
  return ensureCompetitionBudget(dbx, input.competitionId);
}

/**
 * Delegate-only: create a budget expense line for purchased equipment and
 * register the acquisition in Equipo in the same transaction.
 */
export async function registerBudgetEquipmentPurchase(
  dbx: DbOrTx,
  input: {
    competitionId: number;
    actorUserId: string;
    equipmentTypeId: number;
    guardianUserId: string;
    quantity: number;
    unitCents: number;
    date: string;
    description?: string | null;
    source?: string | null;
  },
): Promise<CompetitionBudgetSheet & { createdSkus: string[] }> {
  if (!Number.isInteger(input.quantity) || input.quantity <= 0) {
    throw new BudgetError("Cantidad de equipo inválida");
  }
  assertNonNegativeCents(input.unitCents, "Precio unitario del equipo");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) {
    throw new BudgetError("Fecha de adquisición inválida");
  }

  const sheet = await ensureCompetitionBudget(dbx, input.competitionId);
  if (sheet.budget.status === "closed") {
    throw new BudgetError("El presupuesto ya está cerrado");
  }

  const [type] = await dbx
    .select()
    .from(equipmentTypes)
    .where(eq(equipmentTypes.id, input.equipmentTypeId))
    .limit(1);
  if (!type || type.archivedAt) {
    throw new BudgetError("Tipo de equipo no encontrado");
  }

  const totalCents = input.quantity * input.unitCents;
  assertNonNegativeCents(totalCents, "Total del equipo");
  const label = `${type.name} (${input.quantity})`;
  const description =
    input.description?.trim() ||
    `Compra para ${sheet.competition.name?.trim() || sheet.competition.city}`;
  const source =
    input.source?.trim() ||
    sheet.competition.name?.trim() ||
    sheet.competition.city;

  let createdSkus: string[] = [];
  let acquisitionId: number;
  try {
    const result = await registerAcquisition(dbx as EquipmentDb, {
      actorId: input.actorUserId,
      date: input.date,
      description,
      source,
      kind: "purchase",
      lines: [
        {
          typeId: type.id,
          quantity: input.quantity,
          guardianUserId: input.guardianUserId,
        },
      ],
    });
    acquisitionId = result.acquisitionId;
    createdSkus = result.createdSkus;
  } catch (error) {
    if (error instanceof EquipmentError) {
      throw new BudgetError(error.message);
    }
    throw error;
  }

  const maxSort = Math.max(0, ...sheet.lines.map((line) => line.sortOrder));
  await dbx.insert(competitionBudgetLines).values({
    budgetId: sheet.budget.id,
    kind: "expense",
    category: "equipo",
    label,
    expectedCents: totalCents,
    expectedQuantity: input.quantity,
    expectedUnitCents: input.unitCents,
    actualCents: totalCents,
    actualQuantity: input.quantity,
    actualUnitCents: input.unitCents,
    receiptStatus: "pending",
    isSystem: false,
    equipmentTypeId: type.id,
    equipmentGuardianUserId: input.guardianUserId,
    equipmentAcquisitionId: acquisitionId,
    spendStatus: "none",
    sortOrder: maxSort + 1,
    notes: description,
  });

  const next = await ensureCompetitionBudget(dbx, input.competitionId);
  return { ...next, createdSkus };
}

export async function applyRemanenteToBudget(
  dbx: DbOrTx,
  input: {
    competitionId: number;
    sourceSettlementId: number;
    amountCents: number;
    actorUserId: string;
  },
): Promise<CompetitionBudgetSheet> {
  if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) {
    throw new BudgetError("El monto del remanente debe ser mayor a $0");
  }

  const sheet = await ensureCompetitionBudget(dbx, input.competitionId);
  if (sheet.budget.status === "closed") {
    throw new BudgetError("El presupuesto ya está cerrado");
  }

  const available = await getAvailableRemanentesForCompetition(
    dbx,
    input.competitionId,
    { viewerUserId: input.actorUserId },
  );
  const option = available.find(
    (o) => o.sourceSettlementId === input.sourceSettlementId,
  );
  if (!option) {
    throw new BudgetError("Ese remanente ya no está disponible");
  }
  if (input.amountCents > option.availableCents) {
    throw new BudgetError(
      "El monto excede el saldo disponible de ese remanente",
    );
  }

  const isActualsStage =
    sheet.budget.status !== "draft" && sheet.budget.status !== "plan_submitted";
  const label = `Remanente — ${option.competitionName}`;
  const autoApproved =
    option.ownedByCompetitionLead ||
    option.responsibleUserId === input.actorUserId;
  const spendStatus: BudgetSpendStatus = autoApproved ? "approved" : "proposed";
  const now = new Date();

  const existing = sheet.lines.find(
    (l) =>
      l.category === "remanente" &&
      l.sourceSettlementId === input.sourceSettlementId,
  );

  const noteParts = [
    option.holderName ? `Resguardo con ${option.holderName}` : null,
    !autoApproved && option.responsibleName
      ? `Requiere aprobación de ${option.responsibleName}`
      : null,
  ].filter(Boolean);

  if (existing) {
    await dbx
      .update(competitionBudgetLines)
      .set({
        label,
        expectedCents: input.amountCents,
        actualCents: isActualsStage ? input.amountCents : existing.actualCents,
        spendStatus,
        spendApprovedByUserId: autoApproved ? input.actorUserId : null,
        spendApprovedAt: autoApproved ? now : null,
        notes: noteParts.join(" · ") || null,
        updatedAt: now,
      })
      .where(eq(competitionBudgetLines.id, existing.id));
  } else {
    const maxSort = sheet.lines.reduce(
      (max, l) => (l.sortOrder > max ? l.sortOrder : max),
      0,
    );
    await dbx.insert(competitionBudgetLines).values({
      budgetId: sheet.budget.id,
      kind: "income",
      category: "remanente",
      label,
      expectedCents: input.amountCents,
      actualCents: isActualsStage ? input.amountCents : null,
      receiptStatus: "pending",
      isSystem: false,
      sourceSettlementId: option.sourceSettlementId,
      spendStatus,
      spendApprovedByUserId: autoApproved ? input.actorUserId : null,
      spendApprovedAt: autoApproved ? now : null,
      sortOrder: maxSort + 1,
      notes: noteParts.join(" · ") || null,
    });
  }

  return ensureCompetitionBudget(dbx, input.competitionId);
}

export async function decideBudgetRemanenteLine(
  dbx: DbOrTx,
  input: {
    competitionId: number;
    lineId: number;
    actorUserId: string;
    actorIsDelegate: boolean;
    decision: "approved" | "rejected";
  },
): Promise<CompetitionBudgetSheet> {
  const sheet = await ensureCompetitionBudget(dbx, input.competitionId);
  if (sheet.budget.status === "closed") {
    throw new BudgetError("El presupuesto ya está cerrado");
  }
  const line = sheet.lines.find(
    (l) => l.id === input.lineId && l.category === "remanente",
  );
  if (!line || !line.sourceSettlementId) {
    throw new BudgetError("No se encontró la solicitud de remanente");
  }

  const [settlement] = await dbx
    .select({
      responsibleUserId: amsCompetitionSettlements.responsibleUserId,
    })
    .from(amsCompetitionSettlements)
    .where(eq(amsCompetitionSettlements.id, line.sourceSettlementId))
    .limit(1);

  const isResponsible =
    settlement?.responsibleUserId !== null &&
    settlement?.responsibleUserId === input.actorUserId;
  if (!isResponsible && !input.actorIsDelegate) {
    throw new BudgetError(
      "Solo el organizador principal responsable del remanente (o un delegado) puede aprobar o rechazar su uso",
    );
  }

  await dbx
    .update(competitionBudgetLines)
    .set({
      spendStatus: input.decision,
      spendApprovedByUserId: input.actorUserId,
      spendApprovedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(competitionBudgetLines.id, line.id));

  return ensureCompetitionBudget(dbx, input.competitionId);
}

export async function removeBudgetRemanenteLine(
  dbx: DbOrTx,
  input: {
    competitionId: number;
    lineId: number;
  },
): Promise<CompetitionBudgetSheet> {
  const sheet = await ensureCompetitionBudget(dbx, input.competitionId);
  if (sheet.budget.status === "closed") {
    throw new BudgetError("El presupuesto ya está cerrado");
  }
  await dbx
    .delete(competitionBudgetLines)
    .where(
      and(
        eq(competitionBudgetLines.id, input.lineId),
        eq(competitionBudgetLines.budgetId, sheet.budget.id),
        eq(competitionBudgetLines.category, "remanente"),
      ),
    );
  return ensureCompetitionBudget(dbx, input.competitionId);
}

export type { BudgetSpendStatus };

import type {
  competitionBudgetLines,
  competitionBudgets,
  competitionSponsors,
} from "./schema/budget";

export type BudgetStatus = (typeof competitionBudgets.$inferSelect)["status"];
export type BudgetLineKind =
  (typeof competitionBudgetLines.$inferSelect)["kind"];
export type BudgetLineCategory =
  (typeof competitionBudgetLines.$inferSelect)["category"];
export type BudgetSpendStatus =
  (typeof competitionBudgetLines.$inferSelect)["spendStatus"];
export type BudgetReceiptStatus =
  (typeof competitionBudgetLines.$inferSelect)["receiptStatus"];
export type SponsorType = (typeof competitionSponsors.$inferSelect)["type"];

export const BUDGET_STATUS_LABELS: Record<BudgetStatus, string> = {
  draft: "Borrador",
  plan_submitted: "Presupuesto enviado",
  plan_approved: "Presupuesto aprobado",
  mid_submitted: "Primer avance enviado",
  mid_approved: "Primer avance aprobado",
  final_submitted: "Informe final enviado",
  closed: "Cerrado",
};

/** Latest budget version reflected by the public cost summary table. */
export function budgetSummaryStage(
  status: BudgetStatus,
): "plan" | "mid" | "final" {
  if (status === "final_submitted" || status === "closed") return "final";
  if (status === "mid_submitted" || status === "mid_approved") return "mid";
  return "plan";
}

export const BUDGET_STATUS_TONES: Record<
  BudgetStatus,
  "default" | "success" | "warning" | "info"
> = {
  draft: "default",
  plan_submitted: "warning",
  plan_approved: "success",
  mid_submitted: "warning",
  mid_approved: "success",
  final_submitted: "warning",
  closed: "info",
};

export const BUDGET_LINE_KIND_LABELS: Record<BudgetLineKind, string> = {
  expense: "Gasto",
  income: "Ingreso",
};

export const BUDGET_LINE_CATEGORY_LABELS: Record<BudgetLineCategory, string> = {
  sede: "Sede",
  viaticos_transporte: "Viáticos — transporte",
  viaticos_hospedaje: "Viáticos — hospedaje",
  viaticos_alimentos: "Viáticos — alimentos",
  materiales: "Materiales",
  comida_staff: "Comida de staff",
  premios: "Premios",
  papeleria: "Papelería",
  equipo: "Equipo",
  cuota_wca: "Cuota WCA (Band 2)",
  cuota_ams: "Cuota AMS (máx. 5% / $10)",
  comision_stripe: "Comisión Stripe (3.6% + $3)",
  inscripciones: "Inscripciones",
  patrocinio_efectivo: "Patrocinio en efectivo",
  remanente: "Remanente de competencia anterior",
  otros: "Otros",
};

export const BUDGET_SPEND_STATUS_LABELS: Record<BudgetSpendStatus, string> = {
  none: "Sin solicitar",
  proposed: "Pendiente de aprobación",
  approved: "Aprobado",
  rejected: "Rechazado",
};

export const BUDGET_RECEIPT_STATUS_LABELS: Record<
  BudgetReceiptStatus,
  string
> = {
  pending: "Pendiente",
  in_drive: "En Drive",
  missing_reason: "Sin comprobante",
};

export const SPONSOR_TYPE_LABELS: Record<SponsorType, string> = {
  cash: "Efectivo",
  in_kind: "En especie",
};

/** Seeded expense categories (system cuotas added separately). */
export const DEFAULT_EXPENSE_CATEGORIES: readonly BudgetLineCategory[] = [
  "sede",
  "viaticos_transporte",
  "viaticos_hospedaje",
  "viaticos_alimentos",
  "materiales",
  "comida_staff",
  "premios",
  "papeleria",
];

/** Always-on system fee lines (Stripe is conditional on usesStripe). */
export const ALWAYS_SYSTEM_FEE_CATEGORIES: readonly BudgetLineCategory[] = [
  "cuota_wca",
  "cuota_ams",
];

export const STRIPE_FEE_CATEGORY: BudgetLineCategory = "comision_stripe";
export const WCA_DUES_CATEGORY: BudgetLineCategory = "cuota_wca";

export const SYSTEM_FEE_CATEGORIES: readonly BudgetLineCategory[] = [
  ...ALWAYS_SYSTEM_FEE_CATEGORIES,
  STRIPE_FEE_CATEGORY,
];

/** AMS dues: 5% of MXN fee, floored at $10 MXN per competitor. */
export const FEE_RATE_BPS = 500; // 5%
export const FEE_FLOOR_CENTS_PER_COMPETITOR = 1000; // $10 MXN

/**
 * WCA dues for Mexico (country Band 2): max($0.50 USD, 5% of entry fee in USD)
 * per competitor who participated (results). See
 * https://www.worldcubeassociation.org/wfc/country-bands
 */
export const WCA_BAND_FEE_RATE_BPS = 500; // 5% for bands 1–2
export const WCA_BAND_FLOOR_USD_CENTS = 50; // $0.50 USD

/** Stripe Mexico domestic card rate. */
export const STRIPE_RATE_BPS = 360; // 3.6%
export const STRIPE_FIXED_CENTS = 300; // $3 MXN

/** Format USD amounts stored in cents (e.g. WCA dues). */
export function formatUsdCents(cents: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(cents / 100);
}

/** Organizers can edit the plan only until it is sent (or after a return). */
export const PLAN_EDITABLE_STATUSES: readonly BudgetStatus[] = ["draft"];

/**
 * Organizers can edit actuals/receipts only before a stage is sent (or after
 * the delegate returns it). Each stage has its own editable status.
 */
export const ACTUALS_EDITABLE_STATUS_BY_STAGE = {
  mid: "plan_approved",
  final: "mid_approved",
} as const satisfies Record<"mid" | "final", BudgetStatus>;

/** After plan approval we can sync paying counts from public WCIF. */
export const PAYING_COUNT_SYNC_STATUSES: readonly BudgetStatus[] = [
  "plan_approved",
  "mid_submitted",
  "mid_approved",
  "final_submitted",
  "closed",
];

/**
 * Informe final only: Cuota WCA/AMS actuals use competitors with results.
 * Plan and mid entregas keep using accepted registrations.
 */
export const FINAL_DUES_COUNT_STATUSES: readonly BudgetStatus[] = [
  "mid_approved",
  "final_submitted",
  "closed",
];

export function formatMxnCents(cents: number) {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
  }).format(cents / 100);
}

/** Plain amount for money inputs (no `$`), e.g. `1,200.50`. */
export function formatMxnInput(cents: number) {
  return new Intl.NumberFormat("es-MX", {
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

export function parseMxnToCents(raw: string): number | null {
  const cleaned = raw
    .trim()
    .replace(/\$/g, "")
    .replace(/\s/g, "")
    .replace(/,/g, "");
  if (!cleaned) return 0;
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value < 0) return null;
  return Math.round(value * 100);
}

/**
 * When quantity and unit are both set and positive, total = qty × unit.
 * Otherwise use the explicit total (simple mode).
 */
export function resolveLineTotalCents(opts: {
  quantity: number | null | undefined;
  unitCents: number | null | undefined;
  fallbackCents: number;
}): number {
  const qty = opts.quantity;
  const unit = opts.unitCents;
  if (
    qty != null &&
    unit != null &&
    Number.isInteger(qty) &&
    qty > 0 &&
    Number.isInteger(unit) &&
    unit >= 0
  ) {
    return qty * unit;
  }
  return opts.fallbackCents;
}

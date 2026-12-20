import { describe, expect, it } from "vitest";

import {
  actualDuesCompetitorCount,
  BudgetError,
  buildReopenClosedBudgetPatch,
  countCompetitorsWithResults,
  countPayingCompetitors,
  duesCents,
  duesSystemLabel,
  stripeFeeCents,
  summarizeBudgetLines,
  systemDuesAmountCents,
  wcaDuesEstimatedMxnCents,
  wcaDuesUsdCents,
} from "./budget";
import {
  ALWAYS_SYSTEM_FEE_CATEGORIES,
  parseMxnToCents,
  resolveLineTotalCents,
  STRIPE_FEE_CATEGORY,
  SYSTEM_FEE_CATEGORIES,
} from "./budget-labels";

describe("summarizeBudgetLines", () => {
  it("computes nets and break-even from fee", () => {
    const summary = summarizeBudgetLines(
      [
        {
          kind: "expense",
          category: "sede",
          expectedCents: 500_00,
          actualCents: 480_00,
        },
        {
          kind: "expense",
          category: "cuota_wca",
          expectedCents: 50_00,
          actualCents: 50_00,
        },
        {
          kind: "income",
          category: "inscripciones",
          expectedCents: 1000_00,
          actualCents: 900_00,
        },
        {
          kind: "income",
          category: "patrocinio_efectivo",
          expectedCents: 200_00,
          actualCents: 200_00,
        },
      ],
      100_00,
    );

    expect(summary.expectedExpenseCents).toBe(550_00);
    expect(summary.expectedIncomeCents).toBe(1200_00);
    expect(summary.expectedNetCents).toBe(650_00);
    expect(summary.actualNetCents).toBe(570_00);
    // uncovered = 55000 - 20000 = 35000 → 4 competitors at 10000
    expect(summary.breakEvenCompetitors).toBe(4);
  });
});

describe("duesCents", () => {
  it("uses $10 MXN floor when 5% of fee is lower", () => {
    expect(duesCents(100_00, 1)).toBe(10_00);
    expect(duesCents(100_00, 50)).toBe(500_00);
  });

  it("uses 5% when it exceeds the floor", () => {
    expect(duesCents(300_00, 1)).toBe(15_00);
    expect(duesCents(300_00, 40)).toBe(600_00);
  });

  it("returns 0 for non-positive competitor counts", () => {
    expect(duesCents(300_00, 0)).toBe(0);
    expect(duesCents(300_00, -1)).toBe(0);
  });

  it("does not inflate when revenue includes donations (fee × paying only)", () => {
    // 80 paying at $120 → dues from fee×count, not from a higher donated revenue
    expect(duesCents(120_00, 80)).toBe(80 * 10_00); // 5% of 120 = 6 < 10 → floor
    expect(duesCents(300_00, 80)).toBe(80 * 15_00);
  });
});

describe("stripeFeeCents", () => {
  it("computes 3.6% + $3 MXN per charge", () => {
    expect(stripeFeeCents(12_000_00, 100)).toBe(732_00);
  });

  it("includes refunded charges in gross and charge count", () => {
    // 80 paying kept revenue $10,000 + 5 refunds × $120 fee
    const revenue = 10_000_00;
    const fee = 120_00;
    const refunded = 5;
    const gross = revenue + refunded * fee;
    const charges = 80 + refunded;
    expect(stripeFeeCents(gross, charges)).toBe(
      Math.round((gross * 360) / 10_000) + 300 * charges,
    );
  });
});

describe("system fee categories", () => {
  it("keeps Stripe out of always-on dues categories", () => {
    expect(ALWAYS_SYSTEM_FEE_CATEGORIES).toEqual(["cuota_wca", "cuota_ams"]);
    expect(SYSTEM_FEE_CATEGORIES).toContain(STRIPE_FEE_CATEGORY);
    expect(ALWAYS_SYSTEM_FEE_CATEGORIES).not.toContain(STRIPE_FEE_CATEGORY);
  });
});

describe("systemDuesAmountCents / duesSystemLabel", () => {
  it("zeros waived WCA/AMS dues independently of fee math", () => {
    expect(
      systemDuesAmountCents({
        waived: false,
        feePerCompetitorCents: 300_00,
        count: 40,
      }),
    ).toBe(duesCents(300_00, 40));
    expect(
      systemDuesAmountCents({
        waived: true,
        feePerCompetitorCents: 300_00,
        count: 40,
      }),
    ).toBe(0);
  });

  it("marks waived labels", () => {
    expect(duesSystemLabel("cuota_wca", false)).toBe("Cuota WCA (Band 2)");
    expect(duesSystemLabel("cuota_ams", true)).toBe(
      "Cuota AMS (máx. 5% / $10) (condonada)",
    );
  });

  it("uses participating/accepted count for dues, not paying-only", () => {
    const fee = 250_00;
    const participating = 28;
    const accepted = 30;
    const paying = 25;
    expect(
      systemDuesAmountCents({
        waived: false,
        feePerCompetitorCents: fee,
        count: participating,
      }),
    ).toBe(duesCents(fee, participating));
    expect(
      systemDuesAmountCents({
        waived: false,
        feePerCompetitorCents: fee,
        count: accepted,
      }),
    ).toBe(duesCents(fee, accepted));
    expect(
      systemDuesAmountCents({
        waived: false,
        feePerCompetitorCents: fee,
        count: paying,
      }),
    ).toBe(duesCents(fee, paying));
    expect(duesCents(fee, accepted)).toBeGreaterThan(
      duesCents(fee, participating),
    );
    expect(duesCents(fee, participating)).toBeGreaterThan(
      duesCents(fee, paying),
    );
  });
});

describe("wcaDuesUsdCents (Mexico Band 2)", () => {
  it("uses $0.50 floor when 5% of fee in USD is lower", () => {
    // Enguasados: $100 MXN ≈ $5 USD @ 20 → 5% = $0.25 < $0.50
    expect(
      wcaDuesUsdCents({ feeMxnCents: 100_00, count: 28, mxnPerUsd: 20 }),
    ).toBe(28 * 50); // $14.00
  });

  it("uses 5% of fee in USD when it exceeds the floor", () => {
    // $400 MXN @ 20 = $20 USD → 5% = $1.00 > $0.50
    expect(
      wcaDuesUsdCents({ feeMxnCents: 400_00, count: 10, mxnPerUsd: 20 }),
    ).toBe(10 * 100);
  });

  it("estimates MXN from USD dues × FX", () => {
    const usd = wcaDuesUsdCents({
      feeMxnCents: 100_00,
      count: 28,
      mxnPerUsd: 20,
    });
    expect(wcaDuesEstimatedMxnCents(usd, 20)).toBe(280_00);
  });
});

describe("resolveLineTotalCents", () => {
  it("uses qty × unit when both are set", () => {
    expect(
      resolveLineTotalCents({
        quantity: 3,
        unitCents: 200_00,
        fallbackCents: 999_00,
      }),
    ).toBe(600_00);
  });

  it("falls back to explicit total when qty/unit incomplete", () => {
    expect(
      resolveLineTotalCents({
        quantity: null,
        unitCents: 200_00,
        fallbackCents: 150_00,
      }),
    ).toBe(150_00);
    expect(
      resolveLineTotalCents({
        quantity: 0,
        unitCents: 200_00,
        fallbackCents: 150_00,
      }),
    ).toBe(150_00);
  });
});

describe("countPayingCompetitors", () => {
  it("excludes free-entry staff roles", () => {
    const counts = countPayingCompetitors([
      {
        roles: [],
        registration: { status: "accepted", isCompeting: true },
      },
      {
        roles: ["delegate"],
        registration: { status: "accepted", isCompeting: true },
      },
      {
        roles: ["organizer"],
        registration: { status: "accepted", isCompeting: true },
      },
      {
        roles: [],
        registration: { status: "pending", isCompeting: true },
      },
    ]);
    expect(counts.acceptedCompeting).toBe(3);
    expect(counts.excludedStaff).toBe(2);
    expect(counts.payingCompetitors).toBe(1);
  });
});

describe("countCompetitorsWithResults", () => {
  it("returns null when no rounds have results", () => {
    expect(countCompetitorsWithResults([])).toBeNull();
    expect(
      countCompetitorsWithResults([
        { rounds: [{ results: [] }, { results: null }] },
      ]),
    ).toBeNull();
  });

  it("counts unique personIds across events/rounds (Enguasados-style)", () => {
    expect(
      countCompetitorsWithResults([
        {
          rounds: [
            {
              results: [
                { personId: 1 },
                { personId: 2 },
                { personId: 3 },
              ],
            },
            {
              results: [{ personId: 1 }, { personId: 4 }],
            },
          ],
        },
        {
          rounds: [{ results: [{ personId: 2 }, { personId: 5 }] }],
        },
      ]),
    ).toBe(5);
  });
});

describe("actualDuesCompetitorCount", () => {
  it("uses participating only on informe final statuses", () => {
    expect(
      actualDuesCompetitorCount({
        status: "mid_approved",
        participatingCompetitorCount: 28,
        acceptedCompetitorCount: 30,
        payingCompetitorCount: 25,
        expectedCompetitorCount: 40,
      }),
    ).toBe(28);
    expect(
      actualDuesCompetitorCount({
        status: "final_submitted",
        participatingCompetitorCount: 28,
        acceptedCompetitorCount: 30,
        payingCompetitorCount: 25,
        expectedCompetitorCount: 40,
      }),
    ).toBe(28);
  });

  it("keeps accepted for plan/mid even when results exist", () => {
    expect(
      actualDuesCompetitorCount({
        status: "plan_approved",
        participatingCompetitorCount: 28,
        acceptedCompetitorCount: 30,
        payingCompetitorCount: 25,
        expectedCompetitorCount: 40,
      }),
    ).toBe(30);
    expect(
      actualDuesCompetitorCount({
        status: "mid_submitted",
        participatingCompetitorCount: 28,
        acceptedCompetitorCount: 30,
        payingCompetitorCount: 25,
        expectedCompetitorCount: 40,
      }),
    ).toBe(30);
  });

  it("falls back when participating is missing", () => {
    expect(
      actualDuesCompetitorCount({
        status: "mid_approved",
        participatingCompetitorCount: null,
        acceptedCompetitorCount: 30,
        payingCompetitorCount: 25,
        expectedCompetitorCount: 40,
      }),
    ).toBe(30);
    expect(
      actualDuesCompetitorCount({
        status: "draft",
        participatingCompetitorCount: null,
        acceptedCompetitorCount: null,
        payingCompetitorCount: null,
        expectedCompetitorCount: 40,
      }),
    ).toBe(40);
  });
});

describe("parseMxnToCents", () => {
  it("parses pesos to centavos", () => {
    expect(parseMxnToCents("150")).toBe(150_00);
    expect(parseMxnToCents("150.50")).toBe(150_50);
    expect(parseMxnToCents("$1,200.50")).toBe(1200_50);
    expect(parseMxnToCents("")).toBe(0);
    expect(parseMxnToCents("-1")).toBeNull();
  });
});

describe("buildReopenClosedBudgetPatch", () => {
  it("transitions closed to mid_approved and clears close/final-submit fields", () => {
    const now = new Date("2026-12-19T18:00:00Z");
    const patch = buildReopenClosedBudgetPatch(
      "closed",
      "  Reembolso WCA aprobado  ",
      now,
    );
    expect(patch).toEqual({
      status: "mid_approved",
      closedByUserId: null,
      closedAt: null,
      finalSubmittedByUserId: null,
      finalSubmittedAt: null,
      reviewNote: "Reembolso WCA aprobado",
      updatedAt: now,
    });
  });

  it("rejects empty or whitespace-only reviewNote", () => {
    expect(() => buildReopenClosedBudgetPatch("closed", "   ")).toThrow(
      BudgetError,
    );
    expect(() => buildReopenClosedBudgetPatch("closed", null)).toThrow(
      BudgetError,
    );
  });

  it("rejects non-closed statuses", () => {
    expect(() =>
      buildReopenClosedBudgetPatch("final_submitted", "Reembolso WCA"),
    ).toThrow(BudgetError);
    expect(() =>
      buildReopenClosedBudgetPatch("mid_approved", "Reembolso WCA"),
    ).toThrow(BudgetError);
    expect(() =>
      buildReopenClosedBudgetPatch("draft", "Reembolso WCA"),
    ).toThrow(BudgetError);
  });
});

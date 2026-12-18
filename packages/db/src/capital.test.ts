import { describe, expect, it } from "vitest";

import {
  addOneYearIso,
  computeCapitalSummary,
  computeExpiredRemanenteKeys,
  resolveRemanenteExpiresOn,
  settlementGroupKey,
} from "./capital-labels";

describe("computeCapitalSummary", () => {
  it("computes per-holder capital, remanentes, totals, and ignores pending rows", () => {
    const summary = computeCapitalSummary(
      [
        {
          status: "settled",
          holderUserId: "u-aru",
          holderName: "Aru",
          holderWcaId: "2014MART08",
          amsReserveCents: 382300,
          remanenteCents: 526485,
        },
        {
          status: "settled",
          holderUserId: "u-chris",
          holderName: "Chris",
          holderWcaId: "2016ROBL05",
          amsReserveCents: 5595100,
          remanenteCents: 0,
        },
        {
          status: "pending",
          holderUserId: "u-chris",
          holderName: "Chris",
          holderWcaId: "2016ROBL05",
          amsReserveCents: 999999,
          remanenteCents: 999999,
        },
      ],
      [
        {
          holderUserId: "u-aru",
          holderName: "Aru",
          holderWcaId: "2014MART08",
          amountCents: 1380000,
        },
        {
          holderUserId: "u-chris",
          holderName: "Chris",
          holderWcaId: "2016ROBL05",
          amountCents: 1247310,
        },
      ],
    );

    expect(summary.totals.reserveInCents).toBe(5977400);
    expect(summary.totals.expensesOutCents).toBe(2627310);
    expect(summary.totals.capitalCents).toBe(3350090);
    expect(summary.totals.remanentesCents).toBe(526485);
    expect(summary.totals.totalCents).toBe(3876575);

    const aru = summary.holders.find((h) => h.holderUserId === "u-aru");
    expect(aru?.capitalCents).toBe(-997700);
    expect(aru?.totalCents).toBe(-471215);
  });
});

describe("computeExpiredRemanenteKeys", () => {
  it("flags positive net remanentes past expiry and excludes zeroed-out ones", () => {
    const expired = computeExpiredRemanenteKeys(
      [
        {
          status: "settled",
          competitionId: null,
          competitionName: "444 Puebla 2025",
          remanenteCents: 515885,
          remanenteExpiresOn: "2026-04-26",
        },
        {
          status: "settled",
          competitionId: null,
          competitionName: "Coralito 2024",
          remanenteCents: 28000,
          remanenteExpiresOn: "2025-11-09",
        },
        {
          status: "settled",
          competitionId: null,
          competitionName: "Coralito 2024",
          remanenteCents: -28000,
          remanenteExpiresOn: null,
        },
        {
          status: "settled",
          competitionId: 96,
          competitionName: "Enguasados en Nayarit 2026",
          remanenteCents: 82485,
          remanenteExpiresOn: "2027-12-12",
        },
      ],
      "2026-12-18",
    );

    expect(
      expired.has(
        settlementGroupKey({
          competitionId: null,
          competitionName: "444 Puebla 2025",
        }),
      ),
    ).toBe(true);
    expect(
      expired.has(
        settlementGroupKey({
          competitionId: null,
          competitionName: "Coralito 2024",
        }),
      ),
    ).toBe(false);
    expect(
      expired.has(
        settlementGroupKey({
          competitionId: 96,
          competitionName: "Enguasados en Nayarit 2026",
        }),
      ),
    ).toBe(false);
  });
});

describe("addOneYearIso & resolveRemanenteExpiresOn", () => {
  it("adds one calendar year and clamps Feb 29 to Feb 28 in non-leap years", () => {
    expect(addOneYearIso("2025-04-26")).toBe("2026-04-26");
    expect(addOneYearIso("2024-02-29")).toBe("2025-02-28");
    expect(addOneYearIso("2023-02-28")).toBe("2024-02-28");
  });

  it("prefers explicit expiry, then competition end date + 1y, then settlement date + 1y", () => {
    expect(
      resolveRemanenteExpiresOn({
        remanenteExpiresOn: "2027-01-15",
        competitionEndDate: "2025-06-01",
        settlementDate: "2025-06-05",
      }),
    ).toBe("2027-01-15");

    expect(
      resolveRemanenteExpiresOn({
        remanenteExpiresOn: null,
        competitionEndDate: "2025-06-01",
        settlementDate: "2025-06-05",
      }),
    ).toBe("2026-06-01");

    expect(
      resolveRemanenteExpiresOn({
        remanenteExpiresOn: null,
        competitionEndDate: null,
        settlementDate: "2025-06-05",
      }),
    ).toBe("2026-06-05");

    expect(
      resolveRemanenteExpiresOn({
        remanenteExpiresOn: null,
        competitionEndDate: null,
        settlementDate: null,
      }),
    ).toBeNull();
  });
});

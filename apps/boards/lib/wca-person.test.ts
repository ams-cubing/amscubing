import { afterEach, describe, expect, it, vi } from "vitest";

import { fetchWcaPersonName, normalizeStaffWcaId } from "./wca-person";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("normalizeStaffWcaId", () => {
  it("uppercases a valid WCA ID", () => {
    expect(normalizeStaffWcaId(" 2016toro03 ")).toBe("2016TORO03");
  });

  it("rejects an invalid WCA ID", () => {
    expect(normalizeStaffWcaId("TORO03")).toBeNull();
  });
});

describe("fetchWcaPersonName", () => {
  it("returns the WCA name for a known person", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          person: { wca_id: "2016TORO03", name: "  Ana   López " },
        }),
      }),
    );

    await expect(fetchWcaPersonName("2016toro03")).resolves.toEqual({
      ok: true,
      wcaId: "2016TORO03",
      name: "Ana López",
    });
  });

  it("reports not found on 404", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 404,
        json: async () => ({}),
      }),
    );

    await expect(fetchWcaPersonName("2016TORO03")).resolves.toEqual({
      ok: false,
      reason: "not_found",
    });
  });

  it("reports unavailable when the WCA request fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new Error("network")),
    );

    await expect(fetchWcaPersonName("2016TORO03")).resolves.toEqual({
      ok: false,
      reason: "unavailable",
    });
  });
});

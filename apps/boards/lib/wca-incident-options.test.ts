import { describe, expect, it } from "vitest";

import { incidentOptionsFromWcif } from "./wca-incident-options";

describe("incidentOptionsFromWcif", () => {
  it("keeps accepted competing people sorted by name", () => {
    const { competitors } = incidentOptionsFromWcif({
      persons: [
        {
          name: "Zoe",
          wcaId: "2010zoe01",
          registrantId: 2,
          registration: { status: "accepted", isCompeting: true },
        },
        {
          name: "Ángel",
          wcaId: null,
          registrantId: 1,
          registration: { status: "accepted" },
        },
        {
          name: "Pending",
          registrantId: 3,
          registration: { status: "pending" },
        },
        {
          name: "Staff only",
          registrantId: 4,
          registration: { status: "accepted", isCompeting: false },
        },
        { name: "No registration", registrantId: 5 },
      ],
    });

    expect(competitors).toEqual([
      { registrantId: 1, name: "Ángel", wcaId: null },
      { registrantId: 2, name: "Zoe", wcaId: "2010ZOE01" },
    ]);
  });

  it("lists events with their round counts", () => {
    const { events } = incidentOptionsFromWcif({
      events: [
        { id: "333", rounds: [{}, {}, {}] },
        { id: "222", rounds: [{}, {}] },
        { id: "333bf", rounds: [] },
        { id: "", rounds: [{}] },
      ],
    });

    expect(events).toEqual([
      { eventId: "333", roundCount: 3 },
      { eventId: "222", roundCount: 2 },
      { eventId: "333bf", roundCount: 1 },
    ]);
  });

  it("returns empty options without a WCIF", () => {
    expect(incidentOptionsFromWcif(null)).toEqual({
      competitors: [],
      events: [],
    });
  });
});

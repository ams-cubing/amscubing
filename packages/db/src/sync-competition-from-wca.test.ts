import { describe, expect, it } from "vitest";

import {
  buildCompetitionPatchFromWca,
  mergeEventsPlanFromWca,
} from "./sync-competition-from-wca";

const baseRow = {
  name: "Local Name",
  city: "Local City",
  stateId: "JAL",
  startDate: "2026-01-01",
  endDate: "2026-01-02",
  capacity: 40,
  mainEventId: "333",
  wcaCompetitionUrl:
    "https://www.worldcubeassociation.org/competitions/Example2026",
  statusPublic: "announced",
};

describe("buildCompetitionPatchFromWca", () => {
  it("builds a patch for differing WCA fields", () => {
    const patch = buildCompetitionPatchFromWca(baseRow, {
      name: "Enguasados en Nayarit 2026",
      shortName: "Enguasados en Nayarit 2026",
      city: "Tepic, Nayarit",
      startDate: "2026-12-12",
      endDate: "2026-12-13",
      competitorLimit: 50,
      mainEventId: "333oh",
    });

    expect(patch).toEqual({
      name: "Enguasados en Nayarit 2026",
      city: "Tepic",
      stateId: "NAY",
      startDate: "2026-12-12",
      endDate: "2026-12-13",
      capacity: 50,
      mainEventId: "333oh",
    });
  });

  it("returns an empty patch when nothing differs", () => {
    const patch = buildCompetitionPatchFromWca(
      {
        ...baseRow,
        name: "Same",
        city: "Tepic",
        stateId: "NAY",
        startDate: "2026-12-12",
        endDate: "2026-12-13",
        capacity: 50,
        mainEventId: "333",
      },
      {
        name: "Same",
        shortName: null,
        city: "Tepic, Nayarit",
        startDate: "2026-12-12",
        endDate: "2026-12-13",
        competitorLimit: 50,
        mainEventId: "333",
      },
    );

    expect(patch).toEqual({});
  });

  it("ignores city/state when the WCA city cannot be resolved", () => {
    const patch = buildCompetitionPatchFromWca(baseRow, {
      name: null,
      shortName: null,
      city: "Somewhere, Nowhere",
      startDate: null,
      endDate: null,
      competitorLimit: null,
      mainEventId: null,
    });

    expect(patch).toEqual({});
  });

  it("falls back to short_name when name is missing", () => {
    const patch = buildCompetitionPatchFromWca(baseRow, {
      name: null,
      shortName: "Short Name 2026",
      city: null,
      startDate: null,
      endDate: null,
      competitorLimit: null,
      mainEventId: null,
    });

    expect(patch).toEqual({ name: "Short Name 2026" });
  });

  it("syncs the venue name and address when WCA has values that differ", () => {
    const patch = buildCompetitionPatchFromWca(
      { ...baseRow, venueName: "Old venue", venueAddress: "Old address" },
      {
        name: null,
        shortName: null,
        city: null,
        startDate: null,
        endDate: null,
        competitorLimit: null,
        mainEventId: null,
        venueName: "BLOQUE - Centro de Innovación",
        venueAddress: "Gral. Francisco Villa 1580, Querétaro",
      },
    );

    expect(patch).toEqual({
      venueName: "BLOQUE - Centro de Innovación",
      venueAddress: "Gral. Francisco Villa 1580, Querétaro",
    });
  });

  it("leaves the venue alone when WCA has no venue text", () => {
    const patch = buildCompetitionPatchFromWca(
      { ...baseRow, venueName: "Local venue", venueAddress: "Local address" },
      {
        name: null,
        shortName: null,
        city: null,
        startDate: null,
        endDate: null,
        competitorLimit: null,
        mainEventId: null,
        venueName: "  ",
        venueAddress: null,
      },
    );

    expect(patch).toEqual({});
  });

  it("builds an events patch when the WCA event list differs", () => {
    const patch = buildCompetitionPatchFromWca(
      {
        ...baseRow,
        eventsPlan: [
          {
            eventId: "333",
            expectedCompetitors: 30,
            rounds: 2,
            cutoffCs: null,
            timeLimitCs: null,
          },
        ],
      },
      {
        name: null,
        shortName: null,
        city: null,
        startDate: null,
        endDate: null,
        competitorLimit: null,
        mainEventId: null,
        eventIds: ["333", "222"],
      },
    );

    expect(patch.eventsPlan).toEqual([
      {
        eventId: "333",
        expectedCompetitors: 30,
        rounds: 2,
        cutoffCs: null,
        timeLimitCs: null,
      },
      {
        eventId: "222",
        expectedCompetitors: 40,
        rounds: 1,
        cutoffCs: null,
        timeLimitCs: null,
      },
    ]);
  });
});

describe("mergeEventsPlanFromWca", () => {
  const plan = [
    {
      eventId: "333",
      expectedCompetitors: 30,
      rounds: 2,
      cutoffCs: 1200,
      timeLimitCs: 60000,
    },
    {
      eventId: "pyram",
      expectedCompetitors: 20,
      rounds: 1,
      cutoffCs: null,
      timeLimitCs: null,
    },
  ];

  it("keeps round details for events that stay, adds new ones, drops missing ones", () => {
    const merged = mergeEventsPlanFromWca(plan, ["333", "222"], 50);

    expect(merged).toEqual([
      plan[0],
      {
        eventId: "222",
        expectedCompetitors: 50,
        rounds: 1,
        cutoffCs: null,
        timeLimitCs: null,
      },
    ]);
  });

  it("returns null when the event set already matches", () => {
    expect(mergeEventsPlanFromWca(plan, ["pyram", "333"], 50)).toBeNull();
  });

  it("returns null when WCA has no valid events yet (never clears the plan)", () => {
    expect(mergeEventsPlanFromWca(plan, [], 50)).toBeNull();
    expect(mergeEventsPlanFromWca(plan, ["not-an-event"], 50)).toBeNull();
  });
});

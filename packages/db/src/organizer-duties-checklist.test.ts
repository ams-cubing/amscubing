import { describe, expect, it } from "vitest";

import {
  planOrganizerDutiesChecklistSync,
  shouldReopenOrganizerDutiesCard,
} from "./organizer-duties-checklist";

describe("planOrganizerDutiesChecklistSync", () => {
  it("inserts an item for each organizer when the checklist is empty", () => {
    const plan = planOrganizerDutiesChecklistSync(
      [],
      [
        { id: "u1", name: "Ana" },
        { id: "u2", name: "Bruno" },
      ],
    );

    expect(plan.toDelete).toEqual([]);
    expect(plan.toUpdate).toEqual([]);
    expect(plan.toInsert).toEqual([
      { title: "Ana", organizerUserId: "u1", position: 0 },
      { title: "Bruno", organizerUserId: "u2", position: 1 },
    ]);
  });

  it("leaves matching items alone so done state is preserved", () => {
    const plan = planOrganizerDutiesChecklistSync(
      [
        {
          id: 1,
          title: "Ana",
          organizerUserId: "u1",
          position: 0,
        },
      ],
      [{ id: "u1", name: "Ana" }],
    );

    expect(plan).toEqual({ toDelete: [], toUpdate: [], toInsert: [] });
  });

  it("renames items when the organizer display name changes", () => {
    const plan = planOrganizerDutiesChecklistSync(
      [
        {
          id: 1,
          title: "Ana Vieja",
          organizerUserId: "u1",
          position: 0,
        },
      ],
      [{ id: "u1", name: "Ana Nueva" }],
    );

    expect(plan.toDelete).toEqual([]);
    expect(plan.toInsert).toEqual([]);
    expect(plan.toUpdate).toEqual([{ id: 1, title: "Ana Nueva" }]);
  });

  it("removes managed items for organizers who left", () => {
    const plan = planOrganizerDutiesChecklistSync(
      [
        {
          id: 1,
          title: "Ana",
          organizerUserId: "u1",
          position: 0,
        },
        {
          id: 2,
          title: "Bruno",
          organizerUserId: "u2",
          position: 1,
        },
      ],
      [{ id: "u1", name: "Ana" }],
    );

    expect(plan.toDelete).toEqual([2]);
    expect(plan.toUpdate).toEqual([]);
    expect(plan.toInsert).toEqual([]);
  });

  it("ignores manual items without organizerUserId", () => {
    const plan = planOrganizerDutiesChecklistSync(
      [
        {
          id: 10,
          title: "Nota manual",
          organizerUserId: null,
          position: 0,
        },
      ],
      [{ id: "u1", name: "Ana" }],
    );

    expect(plan.toDelete).toEqual([]);
    expect(plan.toUpdate).toEqual([]);
    expect(plan.toInsert).toEqual([
      { title: "Ana", organizerUserId: "u1", position: 1 },
    ]);
  });

  it("adds new organizers after existing managed items", () => {
    const plan = planOrganizerDutiesChecklistSync(
      [
        {
          id: 1,
          title: "Ana",
          organizerUserId: "u1",
          position: 3,
        },
      ],
      [
        { id: "u1", name: "Ana" },
        { id: "u2", name: "Carla" },
      ],
    );

    expect(plan.toInsert).toEqual([
      { title: "Carla", organizerUserId: "u2", position: 4 },
    ]);
  });
});

describe("shouldReopenOrganizerDutiesCard", () => {
  it("reopens from Hecho or Aprobado when a new organizer is added", () => {
    expect(
      shouldReopenOrganizerDutiesCard({
        addedOrganizers: 1,
        listTitle: "Hecho",
      }),
    ).toBe(true);
    expect(
      shouldReopenOrganizerDutiesCard({
        addedOrganizers: 2,
        listTitle: "Aprobado",
      }),
    ).toBe(true);
  });

  it("leaves Por Hacer and Haciendo alone", () => {
    expect(
      shouldReopenOrganizerDutiesCard({
        addedOrganizers: 1,
        listTitle: "Por Hacer",
      }),
    ).toBe(false);
    expect(
      shouldReopenOrganizerDutiesCard({
        addedOrganizers: 1,
        listTitle: "Haciendo",
      }),
    ).toBe(false);
  });

  it("does not reopen when no organizer was added", () => {
    expect(
      shouldReopenOrganizerDutiesCard({
        addedOrganizers: 0,
        listTitle: "Aprobado",
      }),
    ).toBe(false);
  });
});

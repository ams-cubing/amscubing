import { describe, expect, it, vi } from "vitest";

import {
  shouldBoardBeCompleted,
  syncBoardCompletionState,
} from "./board-completion";

describe("shouldBoardBeCompleted", () => {
  it("returns false when there are no workflow cards", () => {
    expect(shouldBoardBeCompleted([])).toBe(false);
    expect(
      shouldBoardBeCompleted([{ listTitle: "Recursos" }]),
    ).toBe(false);
  });

  it("returns true when every non-Recursos card is in Aprobado", () => {
    expect(
      shouldBoardBeCompleted([
        { listTitle: "Aprobado" },
        { listTitle: "Aprobado" },
        { listTitle: "Recursos" },
      ]),
    ).toBe(true);
  });

  it("returns false when any workflow card is not in Aprobado", () => {
    expect(
      shouldBoardBeCompleted([
        { listTitle: "Aprobado" },
        { listTitle: "Hecho" },
        { listTitle: "Recursos" },
      ]),
    ).toBe(false);
  });

  it("matches list titles case-insensitively", () => {
    expect(
      shouldBoardBeCompleted([
        { listTitle: "  aprobado " },
        { listTitle: "APROBADO" },
      ]),
    ).toBe(true);
  });
});

function createMockDb(opts: {
  board: {
    id: number;
    competitionId: number | null;
    completedAt: Date | null;
    archivedAt: Date | null;
  } | null;
  cardRows: { listTitle: string }[];
  competition?: {
    id: number;
    statusPublic: "reserved" | "confirmed" | "announced" | "suspended";
    statusInternal:
      | "asked_for_help"
      | "looking_for_venue"
      | "venue_found"
      | "wca_approved"
      | "celebrated"
      | "cancelled";
  } | null;
}) {
  const updates: { table: unknown; values: Record<string, unknown> }[] = [];
  const inserts: { table: unknown; values: Record<string, unknown> }[] = [];

  const dbx = {
    query: {
      boards: {
        findFirst: vi.fn().mockResolvedValue(opts.board),
      },
      competitions: {
        findFirst: vi.fn().mockResolvedValue(opts.competition ?? null),
      },
    },
    select: vi.fn().mockReturnValue({
      from: vi.fn().mockReturnValue({
        innerJoin: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue(opts.cardRows),
        }),
      }),
    }),
    update: vi.fn((table: unknown) => ({
      set: vi.fn((values: Record<string, unknown>) => ({
        where: vi.fn(async () => {
          updates.push({ table, values });
        }),
      })),
    })),
    insert: vi.fn((table: unknown) => ({
      values: vi.fn(async (values: Record<string, unknown>) => {
        inserts.push({ table, values });
      }),
    })),
  };

  return { dbx: dbx as unknown as Parameters<typeof syncBoardCompletionState>[0], updates, inserts };
}

describe("syncBoardCompletionState", () => {
  it("marks the linked competition as celebrated when the board completes", async () => {
    const { dbx, updates, inserts } = createMockDb({
      board: { id: 10, competitionId: 42, completedAt: null, archivedAt: null },
      cardRows: [{ listTitle: "Aprobado" }, { listTitle: "Recursos" }],
      competition: {
        id: 42,
        statusPublic: "announced",
        statusInternal: "wca_approved",
      },
    });

    const result = await syncBoardCompletionState(dbx, 10, {
      actorId: "delegate-1",
    });

    expect(result).toEqual({
      boardId: 10,
      shouldBeCompleted: true,
      changed: true,
      completed: true,
      celebrated: true,
    });
    expect(updates).toHaveLength(2);
    expect(updates[1]?.values).toMatchObject({
      statusPublic: "announced",
      statusInternal: "celebrated",
    });
    expect(inserts).toHaveLength(1);
  });

  it("does not celebrate a cancelled or already celebrated competition", async () => {
    const { dbx, updates } = createMockDb({
      board: { id: 10, competitionId: 42, completedAt: null, archivedAt: null },
      cardRows: [{ listTitle: "Aprobado" }],
      competition: {
        id: 42,
        statusPublic: "suspended",
        statusInternal: "cancelled",
      },
    });

    const result = await syncBoardCompletionState(dbx, 10, {
      actorId: "delegate-1",
    });

    expect(result.completed).toBe(true);
    expect(result.celebrated).toBe(false);
    expect(updates).toHaveLength(1);
  });

  it("does not revert competition status if a board is uncompleted", async () => {
    const { dbx, updates } = createMockDb({
      board: {
        id: 10,
        competitionId: 42,
        completedAt: new Date(),
        archivedAt: new Date(),
      },
      cardRows: [{ listTitle: "Hecho" }],
    });

    const result = await syncBoardCompletionState(dbx, 10);

    expect(result).toEqual({
      boardId: 10,
      shouldBeCompleted: false,
      changed: true,
      completed: false,
      celebrated: false,
    });
    expect(updates).toHaveLength(1);
  });
});

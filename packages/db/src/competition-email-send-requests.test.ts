import { describe, expect, it, vi } from "vitest";

vi.mock("./index", () => ({ db: {} }));

import {
  competitionEmailKindLabel,
  loadCompetitionEmailActor,
} from "./competition-email-send-requests";

describe("competitionEmailKindLabel", () => {
  it("labels the three competition email kinds", () => {
    expect(competitionEmailKindLabel("informative")).toBe("Correo informativo");
    expect(competitionEmailKindLabel("final")).toBe("Correo final");
    expect(competitionEmailKindLabel("custom")).toBe("Correo personalizado");
  });
});

describe("loadCompetitionEmailActor", () => {
  it("lets an accepted competition delegate send immediately", async () => {
    const dbx = {
      query: {
        competitionOrganizers: {
          findFirst: vi.fn().mockResolvedValue(undefined),
        },
        competitionDelegates: {
          findFirst: vi.fn().mockResolvedValue({ delegateWcaId: "2015CARD01" }),
        },
      },
    };

    await expect(
      loadCompetitionEmailActor(dbx as never, {
        competitionId: 131,
        userId: "delegate-user",
        wcaId: "2015CARD01",
      }),
    ).resolves.toEqual({
      isDelegate: true,
      isOrganizer: false,
      emailSendWithoutApproval: false,
      canAccess: true,
      canSendNow: true,
      canRequestSend: false,
    });
  });

  it("requires approval for an organizer by default", async () => {
    const dbx = {
      query: {
        competitionOrganizers: {
          findFirst: vi
            .fn()
            .mockResolvedValue({ emailSendWithoutApproval: false }),
        },
        competitionDelegates: {
          findFirst: vi.fn().mockResolvedValue(undefined),
        },
      },
    };

    await expect(
      loadCompetitionEmailActor(dbx as never, {
        competitionId: 131,
        userId: "organizer-user",
        wcaId: null,
      }),
    ).resolves.toMatchObject({
      isOrganizer: true,
      canSendNow: false,
      canRequestSend: true,
    });
  });

  it("lets an exempt organizer send immediately", async () => {
    const dbx = {
      query: {
        competitionOrganizers: {
          findFirst: vi
            .fn()
            .mockResolvedValue({ emailSendWithoutApproval: true }),
        },
        competitionDelegates: {
          findFirst: vi.fn().mockResolvedValue(undefined),
        },
      },
    };

    await expect(
      loadCompetitionEmailActor(dbx as never, {
        competitionId: 131,
        userId: "organizer-user",
        wcaId: null,
      }),
    ).resolves.toMatchObject({
      canSendNow: true,
      canRequestSend: false,
    });
  });

  it("denies staff who are neither delegate nor organizer", async () => {
    const dbx = {
      query: {
        competitionOrganizers: {
          findFirst: vi.fn().mockResolvedValue(undefined),
        },
        competitionDelegates: {
          findFirst: vi.fn().mockResolvedValue(undefined),
        },
      },
    };

    await expect(
      loadCompetitionEmailActor(dbx as never, {
        competitionId: 131,
        userId: "staff-user",
        wcaId: null,
      }),
    ).resolves.toMatchObject({
      canAccess: false,
      canSendNow: false,
      canRequestSend: false,
    });
  });
});

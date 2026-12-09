import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  getSession,
  transaction,
  findFirst,
  revalidatePath,
  updateTag,
  publishCompetitionSocialAnnouncement,
  refreshTorneoDeRubikCoverBestEffort,
  applyStatusTransition,
  assertCanApply,
  claimCompetitionSocialPublish,
  releaseCompetitionSocialPublish,
  dbUpdateSet,
} = vi.hoisted(() => ({
  getSession: vi.fn(),
  transaction: vi.fn(),
  findFirst: vi.fn(),
  revalidatePath: vi.fn(),
  updateTag: vi.fn(),
  publishCompetitionSocialAnnouncement: vi.fn(),
  refreshTorneoDeRubikCoverBestEffort: vi.fn(),
  applyStatusTransition: vi.fn(),
  assertCanApply: vi.fn(),
  claimCompetitionSocialPublish: vi.fn(),
  releaseCompetitionSocialPublish: vi.fn(),
  dbUpdateSet: vi.fn(),
}));

vi.mock("next/headers", () => ({
  headers: vi.fn(async () => new Headers()),
}));

vi.mock("next/cache", () => ({
  revalidatePath,
  updateTag,
}));

vi.mock("@/lib/auth", () => ({
  auth: {
    api: {
      getSession,
    },
  },
}));

vi.mock("@workspace/db", () => ({
  db: {
    transaction,
    update: vi.fn(() => ({
      set: (values: unknown) => {
        dbUpdateSet(values);
        return { where: vi.fn().mockResolvedValue(undefined) };
      },
    })),
    query: {
      competitions: {
        findFirst,
      },
    },
  },
}));

vi.mock("@workspace/db/schema", () => ({
  competitions: { id: "id" },
  logs: {},
}));

vi.mock("@workspace/db/competition-transitions", () => ({
  applyStatusTransition,
  assertCanApply,
}));

vi.mock("@workspace/db/board-card-move", () => ({
  APPROVED_LIST_TITLE: "Aprobado",
  moveCompetitionCardToList: vi.fn().mockResolvedValue({
    moved: false,
    reason: "no_card",
  }),
}));

vi.mock("@workspace/db/notifications", () => ({
  competitionOrganizersOnly: vi.fn().mockResolvedValue([]),
}));

vi.mock("@/lib/calendar-emails", () => ({
  sendCompetitionStatusChangedEmail: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/notification-urls", () => ({
  notificationAppUrls: vi.fn(() => ({
    calendarUrl: "http://localhost:3001",
    boardsUrl: "http://localhost:3002",
  })),
}));

vi.mock("@workspace/social", () => ({
  publishCompetitionSocialAnnouncement,
  refreshTorneoDeRubikCoverBestEffort,
  claimCompetitionSocialPublish,
  releaseCompetitionSocialPublish,
  SOCIAL_PUBLISH_CLAIM_REJECT_MESSAGE:
    "Esta competencia ya se está publicando o ya fue publicada",
}));

vi.mock("@/lib/sync-competition-from-wca", () => ({
  syncAnnouncedCompetitionFromWcaBestEffort: vi
    .fn()
    .mockResolvedValue({ ok: true, message: "synced" }),
}));

import { markAsAnnounced } from "@/app/panel/_actions/mark-as-announced";

const confirmedCompetition = {
  city: "CDMX",
  name: "Test Open 2026",
  startDate: "2026-10-01",
  endDate: "2026-10-02",
  statusPublic: "confirmed",
  statusInternal: "wca_approved",
  wcaCompetitionUrl:
    "https://www.worldcubeassociation.org/competitions/TestOpen2026",
  announcedPostedAt: null,
};

describe("markAsAnnounced", () => {
  beforeEach(() => {
    getSession.mockReset();
    transaction.mockReset();
    findFirst.mockReset();
    revalidatePath.mockReset();
    updateTag.mockReset();
    publishCompetitionSocialAnnouncement.mockReset();
    refreshTorneoDeRubikCoverBestEffort.mockReset();
    refreshTorneoDeRubikCoverBestEffort.mockResolvedValue(undefined);
    applyStatusTransition.mockReset();
    assertCanApply.mockReset();
    assertCanApply.mockImplementation(() => undefined);
    claimCompetitionSocialPublish.mockReset();
    claimCompetitionSocialPublish.mockResolvedValue(true);
    releaseCompetitionSocialPublish.mockReset();
    releaseCompetitionSocialPublish.mockResolvedValue(undefined);
    dbUpdateSet.mockReset();
    applyStatusTransition.mockResolvedValue({
      city: "CDMX",
      from: {
        statusPublic: "confirmed",
        statusInternal: "venue_found",
      },
      to: {
        statusPublic: "announced",
        statusInternal: "wca_approved",
      },
      statusLabel: "Anunciada",
      effects: {
        requiresSocialPublish: true,
        archiveBoard: false,
        notify: true,
      },
    });
    transaction.mockImplementation(
      async (fn: (tx: unknown) => Promise<unknown>) => fn({}),
    );
  });

  it("rejects non-delegates without touching the database", async () => {
    getSession.mockResolvedValue({
      user: { id: "u1", role: "user", wcaId: "2020USER01" },
    });

    const result = await markAsAnnounced(42);

    expect(result).toEqual({
      success: false,
      message: "Solo delegados pueden realizar esta acción",
    });
    expect(findFirst).not.toHaveBeenCalled();
    expect(publishCompetitionSocialAnnouncement).not.toHaveBeenCalled();
    expect(transaction).not.toHaveBeenCalled();
  });

  it("rejects unauthenticated callers", async () => {
    getSession.mockResolvedValue(null);

    const result = await markAsAnnounced(42);

    expect(result).toEqual({
      success: false,
      message: "No autenticado",
    });
    expect(findFirst).not.toHaveBeenCalled();
    expect(transaction).not.toHaveBeenCalled();
  });

  it("rejects when WCA URL is missing", async () => {
    getSession.mockResolvedValue({
      user: { id: "delegate-1", role: "delegate", wcaId: "2010DEL01" },
    });
    findFirst.mockResolvedValue({
      ...confirmedCompetition,
      wcaCompetitionUrl: null,
    });
    publishCompetitionSocialAnnouncement.mockResolvedValue({
      ok: false,
      message:
        "Debes agregar la URL de la competencia en la WCA antes de anunciar.",
    });

    const result = await markAsAnnounced(7);

    expect(result.success).toBe(false);
    expect(result.message).toContain("URL");
    expect(transaction).not.toHaveBeenCalled();
  });

  it("announces successfully when custom social text is empty", async () => {
    getSession.mockResolvedValue({
      user: { id: "delegate-1", role: "delegate", wcaId: "2010DEL01" },
    });
    findFirst.mockResolvedValue({
      ...confirmedCompetition,
      socialCustomText: null,
      socialTags: null,
      socialFlyerUrl: null,
      capacity: 80,
    });
    publishCompetitionSocialAnnouncement.mockResolvedValue({
      ok: true,
      wcaCompetitionUrl: confirmedCompetition.wcaCompetitionUrl,
      facebookPostId: "fb_from_wca_intro",
      instagramMediaId: null,
      displayName: "Test Open 2026",
    });

    const result = await markAsAnnounced(7);

    expect(result.success).toBe(true);
    expect(publishCompetitionSocialAnnouncement).toHaveBeenCalledWith(
      expect.objectContaining({
        socialCustomText: "",
      }),
    );
    expect(transaction).toHaveBeenCalledOnce();
    expect(applyStatusTransition).toHaveBeenCalledOnce();
  });

  it("rejects when the WCA URL is not a real competition", async () => {
    getSession.mockResolvedValue({
      user: { id: "delegate-1", role: "delegate", wcaId: "2010DEL01" },
    });
    findFirst.mockResolvedValue(confirmedCompetition);
    publishCompetitionSocialAnnouncement.mockResolvedValue({
      ok: false,
      message:
        "No se pudo obtener la competencia de la WCA (404). Verifica la URL.",
    });

    const result = await markAsAnnounced(7);

    expect(result.success).toBe(false);
    expect(result.message).toContain("WCA");
    expect(transaction).not.toHaveBeenCalled();
  });

  it("announces successfully even when there is no competition logo", async () => {
    getSession.mockResolvedValue({
      user: { id: "delegate-1", role: "delegate", wcaId: "2010DEL01" },
    });
    findFirst.mockResolvedValue(confirmedCompetition);
    publishCompetitionSocialAnnouncement.mockResolvedValue({
      ok: true,
      wcaCompetitionUrl: confirmedCompetition.wcaCompetitionUrl,
      facebookPostId: "fb_no_logo",
      instagramMediaId: null,
      displayName: "Test Open 2026",
    });

    const result = await markAsAnnounced(7);

    expect(result.success).toBe(true);
    expect(transaction).toHaveBeenCalledOnce();
  });

  it("rejects when Meta publish fails and does not announce", async () => {
    getSession.mockResolvedValue({
      user: { id: "delegate-1", role: "delegate", wcaId: "2010DEL01" },
    });
    findFirst.mockResolvedValue(confirmedCompetition);
    publishCompetitionSocialAnnouncement.mockResolvedValue({
      ok: false,
      message: "Facebook: (#200) Permissions error",
    });

    const result = await markAsAnnounced(7);

    expect(result).toEqual({
      success: false,
      message: "Facebook: (#200) Permissions error",
    });
    expect(transaction).not.toHaveBeenCalled();
    expect(releaseCompetitionSocialPublish).toHaveBeenCalledWith(7);
  });

  it("does not publish when another request holds the publish claim", async () => {
    getSession.mockResolvedValue({
      user: { id: "delegate-1", role: "delegate", wcaId: "2010DEL01" },
    });
    findFirst.mockResolvedValue(confirmedCompetition);
    claimCompetitionSocialPublish.mockResolvedValue(false);

    const result = await markAsAnnounced(7);

    expect(result).toEqual({
      success: false,
      message: "Esta competencia ya se está publicando o ya fue publicada",
      stale: true,
    });
    expect(publishCompetitionSocialAnnouncement).not.toHaveBeenCalled();
    expect(transaction).not.toHaveBeenCalled();
  });

  it("flags stale rows when the transition is no longer allowed", async () => {
    getSession.mockResolvedValue({
      user: { id: "delegate-1", role: "delegate", wcaId: "2010DEL01" },
    });
    findFirst.mockResolvedValue({
      ...confirmedCompetition,
      statusPublic: "announced",
    });
    assertCanApply.mockImplementation(() => {
      throw new Error("No se puede anunciar esta competencia");
    });

    const result = await markAsAnnounced(7);

    expect(result).toEqual({
      success: false,
      message: "No se puede anunciar esta competencia",
      stale: true,
    });
    expect(claimCompetitionSocialPublish).not.toHaveBeenCalled();
    expect(publishCompetitionSocialAnnouncement).not.toHaveBeenCalled();
  });

  it("skips publishing when a Facebook post already exists and only transitions", async () => {
    getSession.mockResolvedValue({
      user: { id: "delegate-1", role: "delegate", wcaId: "2010DEL01" },
    });
    findFirst.mockResolvedValue({
      ...confirmedCompetition,
      facebookPostId: "fb_existing",
      instagramMediaId: "ig_existing",
    });

    const result = await markAsAnnounced(7);

    expect(result.success).toBe(true);
    expect(claimCompetitionSocialPublish).not.toHaveBeenCalled();
    expect(publishCompetitionSocialAnnouncement).not.toHaveBeenCalled();
    expect(applyStatusTransition).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        transitionId: "announce",
        patch: expect.objectContaining({
          facebookPostId: "fb_existing",
          instagramMediaId: "ig_existing",
        }),
      }),
    );
  });

  it("releases the claim when publishing throws", async () => {
    getSession.mockResolvedValue({
      user: { id: "delegate-1", role: "delegate", wcaId: "2010DEL01" },
    });
    findFirst.mockResolvedValue(confirmedCompetition);
    publishCompetitionSocialAnnouncement.mockRejectedValue(
      new Error("network down"),
    );

    const result = await markAsAnnounced(7);

    expect(result.success).toBe(false);
    expect(releaseCompetitionSocialPublish).toHaveBeenCalledWith(7);
    expect(transaction).not.toHaveBeenCalled();
  });

  it("persists post ids and clears the claim before the transition", async () => {
    getSession.mockResolvedValue({
      user: { id: "delegate-1", role: "delegate", wcaId: "2010DEL01" },
    });
    findFirst.mockResolvedValue(confirmedCompetition);
    publishCompetitionSocialAnnouncement.mockResolvedValue({
      ok: true,
      wcaCompetitionUrl: confirmedCompetition.wcaCompetitionUrl,
      facebookPostId: "fb_1",
      instagramMediaId: null,
      displayName: "Test Open 2026",
    });
    transaction.mockRejectedValue(new Error("db down"));

    const result = await markAsAnnounced(7);

    expect(result.success).toBe(false);
    expect(dbUpdateSet).toHaveBeenCalledWith(
      expect.objectContaining({
        facebookPostId: "fb_1",
        socialPublishClaimedAt: null,
      }),
    );
    expect(releaseCompetitionSocialPublish).not.toHaveBeenCalled();
  });

  it("updates the competition after successful social publish", async () => {
    getSession.mockResolvedValue({
      user: { id: "delegate-1", role: "delegate", wcaId: "2010DEL01" },
    });
    findFirst.mockResolvedValue(confirmedCompetition);
    publishCompetitionSocialAnnouncement.mockResolvedValue({
      ok: true,
      wcaCompetitionUrl: confirmedCompetition.wcaCompetitionUrl,
      facebookPostId: "fb_123",
      instagramMediaId: "ig_456",
      displayName: "Test Open 2026",
    });

    const result = await markAsAnnounced(7, {
      wcaCompetitionUrl: confirmedCompetition.wcaCompetitionUrl,
    });

    expect(result).toEqual({
      success: true,
      message:
        "Competencia anunciada y publicada en Facebook e Instagram (simulado: sin publicar en redes)",
    });
    expect(publishCompetitionSocialAnnouncement).toHaveBeenCalledOnce();
    expect(transaction).toHaveBeenCalledOnce();
    expect(applyStatusTransition).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        competitionId: 7,
        transitionId: "announce",
        patch: expect.objectContaining({
          facebookPostId: "fb_123",
          instagramMediaId: "ig_456",
        }),
      }),
    );
  });
});

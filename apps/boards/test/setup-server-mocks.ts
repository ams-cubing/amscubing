import { vi } from "vitest";

export const unauthorizedError = new Error("UNAUTHORIZED");

const boardMocks = vi.hoisted(() => {
  const unauthorizedFn = vi.fn(() => {
    throw unauthorizedError;
  });

  return {
    getSession: vi.fn(),
    unauthorized: unauthorizedFn,
    revalidatePath: vi.fn(),
    canAccessBoard: vi.fn(),
    isBoardArchived: vi.fn(),
    maybeNotifyReadinessSuggestion: vi.fn(),
    maybeConfirmVenueFromApprovedCard: vi.fn(),
    notifyHechoReview: vi.fn(),
    sendBoardNotificationEmail: vi.fn(),
    findFirstCard: vi.fn(),
    findFirstBoardList: vi.fn(),
    findFirstBoard: vi.fn(),
    findFirstLabel: vi.fn(),
    findFirstAttachment: vi.fn(),
    findFirstChecklist: vi.fn(),
    findFirstChecklistItem: vi.fn(),
    findFirstComment: vi.fn(),
    findManyCards: vi.fn(),
    findManyChecklistItems: vi.fn(),
    dbUpdate: vi.fn(),
    dbInsert: vi.fn(),
    dbDelete: vi.fn(),
    isCompetitionOrganizer: vi.fn(),
    syncBoardCompletionState: vi.fn().mockResolvedValue({
      boardId: 0,
      shouldBeCompleted: false,
      changed: false,
      completed: false,
      celebrated: false,
    }),
  };
});

vi.mock("next/headers", () => ({
  headers: vi.fn(async () => new Headers()),
}));

vi.mock("next/navigation", () => ({
  unauthorized: boardMocks.unauthorized,
}));

vi.mock("next/cache", () => ({
  revalidatePath: boardMocks.revalidatePath,
}));

vi.mock("@/lib/auth", () => ({
  auth: {
    api: {
      getSession: boardMocks.getSession,
    },
  },
}));

vi.mock("@/lib/boards", () => ({
  canAccessBoard: boardMocks.canAccessBoard,
  isBoardArchived: boardMocks.isBoardArchived,
}));

vi.mock("@/lib/board-notifications", () => ({
  maybeNotifyReadinessSuggestion: boardMocks.maybeNotifyReadinessSuggestion,
  maybeConfirmVenueFromApprovedCard:
    boardMocks.maybeConfirmVenueFromApprovedCard,
  notifyHechoReview: boardMocks.notifyHechoReview,
}));

vi.mock("@/lib/board-emails", () => ({
  sendBoardNotificationEmail: boardMocks.sendBoardNotificationEmail,
  sendCompetitionStatusChangedEmail: vi.fn(),
}));

vi.mock("@workspace/db/notifications", () => ({
  boardTeamByRole: vi.fn(),
  boardTeamUsers: vi.fn(),
  formatNotificationTitle: vi.fn(),
  hrefForNotification: vi.fn(),
  insertNotifications: vi.fn(),
  isCompetitionOrganizer: boardMocks.isCompetitionOrganizer,
  competitionNotificationRow: vi.fn(),
  competitionOrganizersOnly: vi.fn().mockResolvedValue([]),
  competitionTeamUsers: vi.fn().mockResolvedValue([]),
  formatInternalStatusLabel: vi.fn((s: string) => s),
  formatPublicStatusLabel: vi.fn((s: string) => s),
}));

vi.mock("@workspace/db/board-card-move", () => ({
  APPROVED_LIST_TITLE: "Aprobado",
  HACIENDO_LIST_TITLE: "Haciendo",
  HECHO_LIST_TITLE: "Hecho",
  POR_HACER_LIST_TITLE: "Por Hacer",
  RESOURCES_LIST_TITLE: "Recursos",
  findCompetitionCardByTitles: vi.fn().mockResolvedValue(null),
  moveBoardCardToList: vi.fn().mockResolvedValue({
    moved: false,
    reason: "already_there",
  }),
  moveCompetitionCardToList: vi.fn().mockResolvedValue({
    moved: false,
    reason: "no_card",
  }),
  moveCompetitionCardToHecho: vi.fn().mockResolvedValue({
    moved: false,
    reason: "no_card",
  }),
  moveCompetitionCardToAprobado: vi.fn().mockResolvedValue({
    moved: false,
    reason: "no_card",
  }),
  moveCompetitionCardToHaciendo: vi.fn().mockResolvedValue({
    moved: false,
    reason: "no_card",
  }),
}));

vi.mock("@workspace/db/card-activity", () => ({
  recordCardActivity: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@workspace/db/board-completion", () => ({
  syncBoardCompletionState: (...args: unknown[]) =>
    boardMocks.syncBoardCompletionState(...args),
  shouldBoardBeCompleted: vi.fn().mockReturnValue(false),
}));

vi.mock("@workspace/db", () => ({
  db: {
    query: {
      cards: {
        findFirst: boardMocks.findFirstCard,
        findMany: boardMocks.findManyCards,
      },
      boardLists: {
        findFirst: boardMocks.findFirstBoardList,
      },
      boards: {
        findFirst: boardMocks.findFirstBoard,
      },
      labels: {
        findFirst: boardMocks.findFirstLabel,
      },
      cardAttachments: {
        findFirst: boardMocks.findFirstAttachment,
      },
      checklists: {
        findFirst: boardMocks.findFirstChecklist,
      },
      checklistItems: {
        findFirst: boardMocks.findFirstChecklistItem,
        findMany: boardMocks.findManyChecklistItems,
      },
      cardComments: {
        findFirst: boardMocks.findFirstComment,
      },
      user: {
        findFirst: vi.fn(),
      },
      boardMembers: {
        findFirst: vi.fn(),
      },
      competitionDelegates: {
        findFirst: vi.fn(),
      },
      competitionOrganizers: {
        findFirst: vi.fn(),
      },
    },
    update: (...args: unknown[]) => boardMocks.dbUpdate(...args),
    insert: (...args: unknown[]) => boardMocks.dbInsert(...args),
    delete: (...args: unknown[]) => boardMocks.dbDelete(...args),
    select: vi.fn(() => ({
      from: vi.fn(() => ({
        innerJoin: vi.fn(() => ({
          // Awaitable rows, or `.limit()` for callers that chain it.
          where: vi.fn(() => {
            const rows: unknown[] = [];
            return Object.assign(Promise.resolve(rows), {
              limit: vi.fn().mockResolvedValue(rows),
            });
          }),
        })),
        where: vi.fn().mockResolvedValue([{ maxPosition: 0 }]),
      })),
    })),
  },
}));

export function mockAuthenticatedUser(
  overrides: Partial<{
    id: string;
    role: string;
    wcaId: string;
    name: string;
  }> = {},
) {
  boardMocks.getSession.mockResolvedValue({
    user: {
      id: "user-1",
      role: "user",
      wcaId: "2020TEST01",
      name: "Test User",
      ...overrides,
    },
  });
}

export function mockBoardAccessAllowed() {
  boardMocks.canAccessBoard.mockResolvedValue(true);
  boardMocks.isBoardArchived.mockResolvedValue(false);
}

export function resetBoardMocks() {
  boardMocks.getSession.mockReset();
  boardMocks.unauthorized.mockReset();
  boardMocks.unauthorized.mockImplementation(() => {
    throw unauthorizedError;
  });
  boardMocks.revalidatePath.mockReset();
  boardMocks.canAccessBoard.mockReset();
  boardMocks.isBoardArchived.mockReset();
  boardMocks.maybeNotifyReadinessSuggestion.mockReset();
  boardMocks.maybeConfirmVenueFromApprovedCard.mockReset();
  boardMocks.notifyHechoReview.mockReset();
  boardMocks.sendBoardNotificationEmail.mockReset();
  boardMocks.findFirstCard.mockReset();
  boardMocks.findFirstBoardList.mockReset();
  boardMocks.findFirstBoard.mockReset();
  boardMocks.findFirstLabel.mockReset();
  boardMocks.findFirstAttachment.mockReset();
  boardMocks.findFirstChecklist.mockReset();
  boardMocks.findFirstChecklistItem.mockReset();
  boardMocks.findFirstComment.mockReset();
  boardMocks.findManyCards.mockReset();
  boardMocks.findManyChecklistItems.mockReset();
  boardMocks.dbUpdate.mockReset();
  boardMocks.dbUpdate.mockImplementation(() => ({
    set: () => ({
      where: () => Promise.resolve([]),
    }),
  }));
  boardMocks.dbInsert.mockReset();
  boardMocks.dbDelete.mockReset();
  boardMocks.isCompetitionOrganizer.mockReset();
  boardMocks.syncBoardCompletionState.mockReset();
  boardMocks.syncBoardCompletionState.mockResolvedValue({
    boardId: 0,
    shouldBeCompleted: false,
    changed: false,
    completed: false,
  });
}

export function getBoardMocks() {
  return boardMocks;
}

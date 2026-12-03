import { and, eq, inArray, isNotNull, isNull } from "drizzle-orm";

import { db } from "@workspace/db";
import { isDelegatesBoard } from "@workspace/db/delegates-board";
import { todayInMexico } from "@workspace/db/equipment";
import {
  boardMembers,
  boards,
  competitionDelegates,
  competitionOrganizers,
  competitions,
  type Competition,
  type User,
  user as userTable,
} from "@workspace/db/schema";

const boardListWith = {
  competition: {
    columns: {
      id: true,
      name: true,
      city: true,
      startDate: true,
      endDate: true,
      statusPublic: true,
      statusInternal: true,
    },
  },
} as const;

/**
 * Delegates can open any board; everyone else needs to be a board member or an
 * organizer/delegate of the board's competition. The delegates board is only
 * for delegates.
 */
export async function canAccessBoard(user: User, boardId: number) {
  if (user.role === "delegate") {
    return true;
  }

  const board = await db.query.boards.findFirst({
    where: eq(boards.id, boardId),
    columns: { id: true, name: true, isTemplate: true, competitionId: true },
  });

  if (!board || board.isTemplate || isDelegatesBoard(board)) {
    return false;
  }

  const membership = await db.query.boardMembers.findFirst({
    where: and(
      eq(boardMembers.boardId, boardId),
      eq(boardMembers.userId, user.id),
    ),
  });
  if (membership) {
    return true;
  }

  if (!board.competitionId) {
    return false;
  }

  const [asDelegate, asOrganizer] = await Promise.all([
    user.wcaId
      ? db.query.competitionDelegates.findFirst({
          where: and(
            eq(competitionDelegates.competitionId, board.competitionId),
            eq(competitionDelegates.delegateWcaId, user.wcaId),
          ),
        })
      : undefined,
    db.query.competitionOrganizers.findFirst({
      where: and(
        eq(competitionOrganizers.competitionId, board.competitionId),
        eq(competitionOrganizers.organizerUserId, user.id),
      ),
    }),
  ]);

  return Boolean(asDelegate || asOrganizer);
}

export async function isBoardArchived(boardId: number) {
  const board = await db.query.boards.findFirst({
    where: eq(boards.id, boardId),
    columns: { archivedAt: true },
  });
  return Boolean(board?.archivedAt);
}

async function competitionIdsForUser(user: User) {
  const wcaId = user.wcaId;

  const [delegateRows, organizerRows] = await Promise.all([
    wcaId
      ? db.query.competitionDelegates.findMany({
          where: eq(competitionDelegates.delegateWcaId, wcaId),
          columns: { competitionId: true },
        })
      : [],
    db.query.competitionOrganizers.findMany({
      where: eq(competitionOrganizers.organizerUserId, user.id),
      columns: { competitionId: true },
    }),
  ]);

  return [
    ...new Set([
      ...delegateRows.map((r) => r.competitionId),
      ...organizerRows.map((r) => r.competitionId),
    ]),
  ];
}

async function memberBoardIdsForUser(user: User) {
  const rows = await db.query.boardMembers.findMany({
    where: eq(boardMembers.userId, user.id),
    columns: { boardId: true },
  });
  return rows.map((r) => r.boardId);
}

type BoardListCompetition = Pick<
  Competition,
  | "id"
  | "name"
  | "city"
  | "startDate"
  | "endDate"
  | "statusPublic"
  | "statusInternal"
>;

type BoardListRow = {
  id: number;
  name: string;
  competitionId: number | null;
  archivedAt: Date | null;
  boardsToolsBeta: boolean;
  isTemplate: boolean;
  competition: BoardListCompetition | null;
};

function annotateHomeBoards<T extends BoardListRow>(
  rows: T[],
  competitionIds: Set<number>,
  memberBoardIds: Set<number>,
) {
  return rows.map((board) => ({
    ...board,
    isDelegatesBoard: isDelegatesBoard(board),
    isMine:
      memberBoardIds.has(board.id) ||
      (board.competitionId != null && competitionIds.has(board.competitionId)),
  }));
}

/** Serializable board row for the home list + filters. */
export type HomeBoard = {
  id: number;
  name: string;
  competitionId: number | null;
  archivedAt: string | null;
  isDelegatesBoard: boolean;
  boardsToolsBeta: boolean;
  isMine: boolean;
  competition: {
    id: number;
    name: string | null;
    city: string;
    startDate: string | null;
    endDate: string | null;
    statusPublic: BoardListCompetition["statusPublic"];
  } | null;
};

export function toHomeBoard(
  board: BoardListRow & { isDelegatesBoard: boolean; isMine: boolean },
): HomeBoard {
  return {
    id: board.id,
    name: board.name,
    competitionId: board.competitionId,
    archivedAt: board.archivedAt?.toISOString() ?? null,
    isDelegatesBoard: board.isDelegatesBoard,
    boardsToolsBeta: board.boardsToolsBeta,
    isMine: board.isMine,
    competition: board.competition
      ? {
          id: board.competition.id,
          name: board.competition.name,
          city: board.competition.city,
          startDate: board.competition.startDate,
          endDate: board.competition.endDate,
          statusPublic: board.competition.statusPublic,
        }
      : null,
  };
}

export async function listAccessibleBoards(user: User) {
  const [competitionIds, memberBoardIds] = await Promise.all([
    competitionIdsForUser(user),
    memberBoardIdsForUser(user),
  ]);
  const competitionIdSet = new Set(competitionIds);
  const memberBoardIdSet = new Set(memberBoardIds);

  if (user.role === "delegate") {
    const rows = await db.query.boards.findMany({
      where: and(eq(boards.isTemplate, false), isNull(boards.archivedAt)),
      with: boardListWith,
      orderBy: (board, { desc }) => [desc(board.createdAt)],
    });
    return annotateHomeBoards(rows, competitionIdSet, memberBoardIdSet).map(
      toHomeBoard,
    );
  }

  const fromCompetition =
    competitionIds.length > 0
      ? await db.query.boards.findMany({
          where: and(
            eq(boards.isTemplate, false),
            isNull(boards.archivedAt),
            inArray(boards.competitionId, competitionIds),
          ),
          with: boardListWith,
          orderBy: (board, { desc }) => [desc(board.createdAt)],
        })
      : [];

  const fromMembership =
    memberBoardIds.length > 0
      ? await db.query.boards.findMany({
          where: and(
            eq(boards.isTemplate, false),
            isNull(boards.archivedAt),
            inArray(boards.id, memberBoardIds),
          ),
          with: boardListWith,
          orderBy: (board, { desc }) => [desc(board.createdAt)],
        })
      : [];

  const byId = new Map<number, BoardListRow>();
  for (const board of [...fromCompetition, ...fromMembership]) {
    byId.set(board.id, board);
  }

  return annotateHomeBoards(
    [...byId.values()],
    competitionIdSet,
    memberBoardIdSet,
  ).map(toHomeBoard);
}

function compareActiveBoards(
  a: {
    name: string;
    competition?: { startDate: string | null; endDate: string | null } | null;
  },
  b: {
    name: string;
    competition?: { startDate: string | null; endDate: string | null } | null;
  },
) {
  const aStart = a.competition?.startDate ?? "";
  const bStart = b.competition?.startDate ?? "";
  if (aStart !== bStart) return aStart.localeCompare(bStart);
  const aEnd = a.competition?.endDate ?? "";
  const bEnd = b.competition?.endDate ?? "";
  if (aEnd !== bEnd) return aEnd.localeCompare(bEnd);
  return a.name.localeCompare(b.name, "es");
}

/** Split non-archived boards into home sections. */
export function partitionHomeBoards<
  T extends {
    name: string;
    isDelegatesBoard?: boolean;
    competitionId?: number | null;
    competition?: { startDate: string | null; endDate: string | null } | null;
  },
>(boards: T[], today = todayInMexico()) {
  const pendientes: T[] = [];
  const active: T[] = [];
  const blank: T[] = [];
  const past: T[] = [];

  for (const board of boards) {
    if (board.isDelegatesBoard) {
      pendientes.push(board);
      continue;
    }

    if (board.competition) {
      const endDate = board.competition.endDate;
      if (endDate && endDate < today) {
        past.push(board);
      } else {
        active.push(board);
      }
      continue;
    }

    blank.push(board);
  }

  active.sort(compareActiveBoards);
  past.sort((a, b) => {
    const aEnd = a.competition?.endDate ?? "";
    const bEnd = b.competition?.endDate ?? "";
    return bEnd.localeCompare(aEnd);
  });

  return { pendientes, active, blank, past };
}

export async function listArchivedBoards(user: User) {
  const [competitionIds, memberBoardIds] = await Promise.all([
    competitionIdsForUser(user),
    memberBoardIdsForUser(user),
  ]);
  const competitionIdSet = new Set(competitionIds);
  const memberBoardIdSet = new Set(memberBoardIds);

  if (user.role === "delegate") {
    const rows = await db.query.boards.findMany({
      where: and(eq(boards.isTemplate, false), isNotNull(boards.archivedAt)),
      with: boardListWith,
      orderBy: (board, { desc }) => [desc(board.archivedAt)],
    });
    return annotateHomeBoards(rows, competitionIdSet, memberBoardIdSet).map(
      toHomeBoard,
    );
  }

  const fromCompetition =
    competitionIds.length > 0
      ? await db.query.boards.findMany({
          where: and(
            eq(boards.isTemplate, false),
            isNotNull(boards.archivedAt),
            inArray(boards.competitionId, competitionIds),
          ),
          with: boardListWith,
          orderBy: (board, { desc }) => [desc(board.archivedAt)],
        })
      : [];

  const fromMembership =
    memberBoardIds.length > 0
      ? await db.query.boards.findMany({
          where: and(
            eq(boards.isTemplate, false),
            isNotNull(boards.archivedAt),
            inArray(boards.id, memberBoardIds),
          ),
          with: boardListWith,
          orderBy: (board, { desc }) => [desc(board.archivedAt)],
        })
      : [];

  const byId = new Map<number, BoardListRow>();
  for (const board of [...fromCompetition, ...fromMembership]) {
    byId.set(board.id, board);
  }

  return annotateHomeBoards(
    [...byId.values()],
    competitionIdSet,
    memberBoardIdSet,
  )
    .map(toHomeBoard)
    .sort((a, b) => {
      const aTime = a.archivedAt ? Date.parse(a.archivedAt) : 0;
      const bTime = b.archivedAt ? Date.parse(b.archivedAt) : 0;
      return bTime - aTime;
    });
}

export async function listTemplates(user: User) {
  if (user.role !== "delegate") {
    return [];
  }

  const memberBoardIds = new Set(await memberBoardIdsForUser(user));
  const rows = await db.query.boards.findMany({
    where: eq(boards.isTemplate, true),
    with: boardListWith,
    orderBy: (board, { asc }) => [asc(board.name)],
  });

  return annotateHomeBoards(rows, new Set(), memberBoardIds).map(toHomeBoard);
}

export async function getBoardForUser(user: User, boardId: number) {
  const allowed = await canAccessBoard(user, boardId);
  if (!allowed) {
    return null;
  }

  const board = await findBoardDetail(boardId);
  if (!board) return null;

  const delegatesBoard = isDelegatesBoard(board);
  return {
    ...board,
    isDelegatesBoard: delegatesBoard,
    delegateTeam: delegatesBoard
      ? await db.query.user.findMany({
          where: eq(userTable.role, "delegate"),
          columns: { id: true, name: true, image: true, wcaId: true },
          orderBy: (row, { asc }) => [asc(row.name)],
        })
      : [],
  };
}

function findBoardDetail(boardId: number) {
  return db.query.boards.findFirst({
    where: eq(boards.id, boardId),
    with: {
      competition: {
        columns: {
          id: true,
          name: true,
          nameReason: true,
          city: true,
          startDate: true,
          endDate: true,
          capacity: true,
          stationCount: true,
          zoneCount: true,
          eventsPlan: true,
          mainEventId: true,
          statusPublic: true,
          statusInternal: true,
          wcaCompetitionUrl: true,
          socialCustomText: true,
          socialTags: true,
          socialFlyerUrl: true,
          announcedPostedAt: true,
          facebookPostId: true,
          instagramMediaId: true,
          socialPublishedManually: true,
          finalEmailSubject: true,
          finalEmailBody: true,
          finalEmailSurveyUrl: true,
          finalEmailCertificatesUrl: true,
          finalEmailPhotosUrl: true,
          finalEmailExpenseUrl: true,
          finalEmailSentAt: true,
          finalEmailSentByUserId: true,
          finalEmailRecipientCount: true,
          informativeEmailSubject: true,
          informativeEmailBody: true,
          informativeEmailUpdateNote: true,
          informativeEmailCheckIn: true,
          informativeEmailTutorialTime: true,
          informativeEmailScheduleUrl: true,
          informativeEmailAddress: true,
          informativeEmailMapsUrl: true,
          informativeEmailParking: true,
          informativeEmailUnofficialEvents: true,
          informativeEmailGroupsUrl: true,
          informativeEmailThanks: true,
          informativeEmailSentAt: true,
          informativeEmailSentByUserId: true,
          informativeEmailRecipientCount: true,
        },
        with: {
          state: {
            columns: { name: true },
          },
          delegates: {
            with: {
              delegate: true,
            },
          },
          organizers: {
            with: {
              organizer: true,
            },
          },
        },
      },
      members: {
        with: {
          user: true,
        },
      },
      labels: true,
      lists: {
        orderBy: (list, { asc }) => [asc(list.position)],
        with: {
          cards: {
            orderBy: (card, { asc }) => [asc(card.position)],
            with: {
              cardLabels: {
                with: {
                  label: true,
                },
              },
              checklists: {
                with: {
                  items: true,
                },
              },
              attachments: {
                orderBy: (attachment, { desc }) => [
                  desc(attachment.createdAt),
                  desc(attachment.id),
                ],
              },
              members: {
                with: {
                  user: true,
                },
              },
              comments: {
                orderBy: (comment, { asc }) => [asc(comment.createdAt)],
                with: {
                  author: true,
                },
              },
            },
          },
        },
      },
    },
  });
}

export async function getCompetitionName(competitionId: number) {
  const competition = await db.query.competitions.findFirst({
    where: eq(competitions.id, competitionId),
    columns: { name: true, city: true, startDate: true },
  });

  if (!competition) return `Competencia #${competitionId}`;

  return competition.name || `${competition.city} — ${competition.startDate}`;
}

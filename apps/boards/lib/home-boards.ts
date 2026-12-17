import type { Competition } from "@workspace/db/schema";

/** Serializable board row for the home list + filters (client-safe). */
export type HomeBoard = {
  id: number;
  name: string;
  competitionId: number | null;
  archivedAt: string | null;
  completedAt: string | null;
  isDelegatesBoard: boolean;
  boardsToolsBeta: boolean;
  isMine: boolean;
  competition: {
    id: number;
    name: string | null;
    city: string;
    startDate: string | null;
    endDate: string | null;
    statusPublic: Competition["statusPublic"];
  } | null;
};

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

/** Split non-archived boards into home sections. Pass `today` from the server. */
export function partitionHomeBoards<
  T extends {
    name: string;
    isDelegatesBoard?: boolean;
    competitionId?: number | null;
    competition?: { startDate: string | null; endDate: string | null } | null;
  },
>(boards: T[], today: string) {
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

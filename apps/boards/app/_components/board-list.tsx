import Link from "next/link";
import { Bell } from "lucide-react";

import type { Competition } from "@workspace/db/schema";
import { Badge } from "@workspace/ui/components/badge";
import { cn } from "@workspace/ui/lib/utils";

import { formatCompetitionDateLabel } from "@/lib/competition-dates";
import {
  formatPublicStatus,
  getPublicStatusColor,
} from "@/lib/competition-status";

export type BoardListItem = {
  id: number;
  name: string;
  competitionId?: number | null;
  archivedAt?: string | Date | null;
  completedAt?: string | Date | null;
  isDelegatesBoard?: boolean;
  boardsToolsBeta?: boolean;
  competition?: {
    id: number;
    name: string | null;
    city: string;
    startDate: string | null;
    endDate?: string | null;
    statusPublic: Competition["statusPublic"] | null;
  } | null;
};

export function BoardList({
  boards,
  emptyMessage,
  showBlankBadge = true,
  showDelegatesBadge = false,
  unreadByBoard = {},
}: {
  boards: BoardListItem[];
  emptyMessage: string;
  showBlankBadge?: boolean;
  /** When the board already lives under “Pendientes de delegados”. */
  showDelegatesBadge?: boolean;
  unreadByBoard?: Record<number, number>;
}) {
  if (boards.length === 0) {
    return (
      <div className="rounded-lg border border-dashed p-10 text-center">
        <p className="text-muted-foreground">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {boards.map((board) => {
        const unreadCount = unreadByBoard[board.id] ?? 0;
        const statusBadge = board.competition?.statusPublic ? (
          <Badge
            className={cn(
              "shrink-0 border-transparent",
              getPublicStatusColor(board.competition.statusPublic),
            )}
          >
            {formatPublicStatus(board.competition.statusPublic)}
          </Badge>
        ) : null;

        const blankBadge =
          board.isDelegatesBoard && showDelegatesBadge ? (
            <Badge variant="secondary" className="shrink-0">
              Solo delegados
            </Badge>
          ) : !board.competition &&
            !board.isDelegatesBoard &&
            showBlankBadge ? (
            <Badge variant="secondary" className="shrink-0">
              Sin competencia
            </Badge>
          ) : null;

        const archivedBadge = board.completedAt ? (
          <Badge variant="outline" className="shrink-0">
            Completado
          </Badge>
        ) : board.archivedAt ? (
          <Badge variant="outline" className="shrink-0">
            Archivado
          </Badge>
        ) : null;

        const toolsBetaBadge = board.boardsToolsBeta ? (
          <Badge
            variant="accent"
            className="shrink-0"
            title="Herramientas nuevas del tablero (presupuesto, categorías/horario, detalles, staff y correos informativo/final)"
          >
            Beta
          </Badge>
        ) : null;

        const unreadBadge =
          unreadCount > 0 ? (
            <span
              className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[#e85d75] px-1.5 py-0.5 text-xs font-medium text-white"
              title={`${unreadCount} notificación${unreadCount === 1 ? "" : "es"} sin leer`}
            >
              <Bell className="size-3.5" />
              {unreadCount}
            </span>
          ) : null;

        const dateLabel =
          board.competition?.startDate && board.competition.endDate
            ? formatCompetitionDateLabel(
                board.competition.startDate,
                board.competition.endDate,
              )
            : board.competition?.startDate
              ? formatCompetitionDateLabel(
                  board.competition.startDate,
                  board.competition.startDate,
                )
              : null;

        return (
          <li key={board.id} className="min-w-0">
            <Link
              prefetch={false}
              href={`/boards/${board.id}`}
              className={cn(
                "flex min-h-20 items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3.5",
                "transition-colors hover:bg-accent/40 focus-visible:outline-none",
                "focus-visible:ring-2 focus-visible:ring-ring/50",
              )}
            >
              <div className="min-w-0 flex-1 space-y-1">
                <span className="block truncate font-medium">{board.name}</span>
                {board.competition ? (
                  <span className="block truncate text-xs text-muted-foreground">
                    {board.competition.city}
                    {dateLabel ? ` · ${dateLabel}` : ""}
                  </span>
                ) : null}
              </div>
              <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                {unreadBadge}
                {toolsBetaBadge}
                {blankBadge}
                {statusBadge}
                {archivedBadge}
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

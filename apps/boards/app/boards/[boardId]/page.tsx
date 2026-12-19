import { notFound } from "next/navigation";
import { and, eq, isNull } from "drizzle-orm";

import { canAccessBoardsApp } from "@workspace/auth/boards-access";
import { db } from "@workspace/db";
import { evaluateBoardReadiness } from "@workspace/db/board-readiness";
import { countUnreadNotificationsByCard } from "@workspace/db/notifications";
import { boardInvites } from "@workspace/db/schema";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@workspace/ui/components/avatar";
import { AvatarGroup } from "@workspace/ui/components/avatar-group";
import { Badge } from "@workspace/ui/components/badge";
import { cn } from "@workspace/ui/lib/utils";

import { BoardsAccessDenied } from "@/app/_components/boards-access-denied";
import { BoardKanban } from "./_components/board-kanban";
import { BoardReadinessBanner } from "./_components/board-readiness-banner";
import { BoardDelegateControls } from "./_components/board-delegate-controls";
import { getCompetitionTeam } from "./_lib/team";
import { getBoardForUser } from "@/lib/boards";
import {
  formatPublicStatus,
  getPublicStatusColor,
} from "@/lib/competition-status";
import { formatCompetitionDateLabel } from "@/lib/competition-dates";
import { requireSessionOrUnauthorized } from "@/lib/session";
import { getBoardsUrl, getCalendarUrl } from "@/lib/urls";

import { boardHasToolsBeta } from "./_lib/boards-tools-beta";

function initials(name: string) {
  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

export default async function BoardPage({
  params,
  searchParams,
}: {
  params: Promise<{ boardId: string }>;
  searchParams: Promise<{ card?: string | string[] }>;
}) {
  const { boardId: boardIdParam } = await params;
  const { card: cardParam } = await searchParams;
  const boardId = Number(boardIdParam);
  if (!Number.isFinite(boardId)) notFound();

  const cardRaw = Array.isArray(cardParam) ? cardParam[0] : cardParam;
  const parsedCardId = cardRaw ? Number(cardRaw) : NaN;
  const initialCardId = Number.isFinite(parsedCardId) ? parsedCardId : null;

  const session = await requireSessionOrUnauthorized();
  const user = session.user;

  const board = await getBoardForUser(user, boardId);

  if (!board) {
    if (!(await canAccessBoardsApp(user))) {
      return <BoardsAccessDenied />;
    }
    notFound();
  }

  const unreadByCard = await countUnreadNotificationsByCard(user.id, boardId);

  // Readiness is advisory; never block opening the board if it fails.
  let readiness: Awaited<ReturnType<typeof evaluateBoardReadiness>> | null =
    null;
  if (board.competition) {
    try {
      readiness = await evaluateBoardReadiness(boardId);
    } catch (error) {
      console.error("boards.readiness_failed", boardId, error);
    }
  }

  const isDelegate = user.role === "delegate";
  const isArchived = Boolean(board.archivedAt);
  const isCompleted = Boolean(board.completedAt);
  const calendarUrl = getCalendarUrl();
  const competitionHref = board.competition
    ? `${calendarUrl}/panel/competencias/${board.competition.id}`
    : null;

  const activeInvite =
    isDelegate && !board.isTemplate && !board.isDelegatesBoard
      ? await db.query.boardInvites.findFirst({
          where: and(
            eq(boardInvites.boardId, boardId),
            isNull(boardInvites.revokedAt),
          ),
        })
      : null;

  const teamPeople = getCompetitionTeam(board);
  const boardsToolsEnabled = await boardHasToolsBeta(boardId);

  return (
    <div className="flex flex-1 flex-col md:min-h-0 md:overflow-hidden">
      {isArchived && (
        <div className="shrink-0 border-b bg-muted/50 px-4 py-2 text-center text-sm text-muted-foreground">
          {isCompleted
            ? "Este tablero está completado (todas las tarjetas en Aprobado) y archivado; no se puede editar."
            : "Este tablero está archivado y no se puede editar."}
          {isDelegate ? " Puedes desarchivarlo o eliminarlo." : ""}
        </div>
      )}
      <div className="shrink-0 border-b px-4 py-3">
        <div className="mx-auto flex w-full max-w-400 flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <h1 className="min-w-0 text-lg font-semibold tracking-tight wrap-break-word">
                {board.name}
              </h1>
              {board.isTemplate && <Badge variant="secondary">Plantilla</Badge>}
              {isCompleted ? (
                <Badge variant="outline">Completado</Badge>
              ) : isArchived ? (
                <Badge variant="outline">Archivado</Badge>
              ) : null}
              {board.isDelegatesBoard ? (
                <Badge variant="secondary">Solo delegados</Badge>
              ) : (
                !board.isTemplate &&
                !board.competition && (
                  <Badge variant="secondary">Sin competencia</Badge>
                )
              )}
            </div>
            {board.competition && (
              <p className="text-sm text-muted-foreground">
                {board.competition.city}
                {board.competition.startDate
                  ? ` · ${formatCompetitionDateLabel(
                      board.competition.startDate,
                      board.competition.endDate ?? board.competition.startDate,
                    )}`
                  : ""}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {teamPeople.length > 0 ? (
              <AvatarGroup size={24}>
                {teamPeople.map((person) => (
                  <Avatar
                    key={person.userId}
                    title={`${person.name}${person.isPrimary ? " (Principal)" : ""}`}
                  >
                    <AvatarImage
                      src={person.image || undefined}
                      alt={person.name}
                    />
                    <AvatarFallback>{initials(person.name)}</AvatarFallback>
                  </Avatar>
                ))}
              </AvatarGroup>
            ) : board.competition ? (
              <span className="text-sm text-muted-foreground">Sin equipo</span>
            ) : null}
            {board.competition && (
              <Badge
                className={cn(
                  "border-transparent",
                  getPublicStatusColor(board.competition.statusPublic),
                )}
              >
                {formatPublicStatus(board.competition.statusPublic)}
              </Badge>
            )}
            {competitionHref && (
              <a
                href={competitionHref}
                title="El nombre del tablero sigue al de la competencia; se cambia en el calendario"
                className="text-sm text-muted-foreground underline-offset-4 hover:underline"
              >
                Ver en calendario
              </a>
            )}
            {isDelegate && !board.isDelegatesBoard && (
              <BoardDelegateControls
                boardId={board.id}
                boardName={board.name}
                isTemplate={board.isTemplate}
                canRename={!board.competition}
                isArchived={isArchived}
                inviteUrl={
                  activeInvite
                    ? `${getBoardsUrl()}/invitar/${activeInvite.token}`
                    : null
                }
                inviteId={activeInvite?.id ?? null}
                members={(board.members ?? [])
                  .filter((m) => m.user)
                  .map((m) => ({
                    userId: m.user.id,
                    name: m.user.name,
                    wcaId: m.user.wcaId,
                  }))}
              />
            )}
          </div>
        </div>
      </div>
      {readiness?.suggestion && !board.isTemplate ? (
        <BoardReadinessBanner
          boardId={boardId}
          suggestion={readiness.suggestion}
          competitionHref={competitionHref}
          isDelegate={isDelegate}
        />
      ) : null}
      <BoardKanban
        board={board}
        readOnly={isArchived}
        initialCardId={initialCardId}
        canApproveCards={isDelegate}
        canManageSocialPublish={isDelegate}
        boardsToolsEnabled={boardsToolsEnabled}
        unreadByCard={unreadByCard}
        currentUserId={user.id}
      />
    </div>
  );
}

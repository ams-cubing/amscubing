"use client";

import { Archive, ArchiveRestore, RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";

import {
  APPROVED_LIST_TITLE,
  RESOURCES_LIST_TITLE,
  isListTitle,
} from "@workspace/db/board-readiness-labels";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog";
import {
  Kanban,
  KanbanBoard,
  KanbanOverlay,
} from "@workspace/ui/components/kanban";
import { toast } from "sonner";

import { markCardNotificationsReadAction } from "@/app/_actions/notifications";
import { runBoardAction } from "@/lib/run-board-action";

import {
  moveCardAction,
  unarchiveCardAction,
} from "../_actions/board-actions";
import { isDelegateOnlyCard } from "../_lib/delegate-only-card";
import { useBoardFreshness } from "../_lib/use-board-freshness";
import {
  boardToColumns,
  cardKey,
  flattenCards,
  isCardRelevantNow,
  listKey,
  parseCardKey,
  parseListKey,
  type BoardDetail,
  type ColumnsState,
} from "../_lib/types";
import { CardDialog } from "./card-dialog";
import { CardSpecialSectionBoundary } from "./card-dialog/card-special-section-boundary";
import { KanbanCardFace } from "./kanban-card-face";
import { AddListForm, BoardKanbanColumn } from "./kanban-column";

function findCardColumn(columns: ColumnsState, cardId: string) {
  for (const [columnId, cardIds] of Object.entries(columns)) {
    if (cardIds.includes(cardId)) return columnId;
  }
  return null;
}

function cardPlacementChanged(
  previous: ColumnsState,
  next: ColumnsState,
  cardId: string,
) {
  const prevList = findCardColumn(previous, cardId);
  const nextList = findCardColumn(next, cardId);
  if (!prevList || !nextList) return false;
  if (prevList !== nextList) return true;
  return (
    previous[prevList]!.indexOf(cardId) !== next[nextList]!.indexOf(cardId)
  );
}

export function BoardKanban({
  board,
  readOnly = false,
  initialCardId = null,
  canApproveCards = false,
  canManageSocialPublish = false,
  boardsToolsEnabled = false,
  unreadByCard = {},
  currentUserId = null,
}: {
  board: BoardDetail;
  readOnly?: boolean;
  initialCardId?: number | null;
  canApproveCards?: boolean;
  canManageSocialPublish?: boolean;
  boardsToolsEnabled?: boolean;
  unreadByCard?: Record<number, number>;
  currentUserId?: string | null;
}) {
  const router = useRouter();
  const [columns, setColumns] = React.useState<ColumnsState>(() =>
    boardToColumns(board),
  );
  const [selectedCardId, setSelectedCardId] = React.useState<string | null>(
    () => (initialCardId != null ? cardKey(initialCardId) : null),
  );
  const [archivedDialogOpen, setArchivedDialogOpen] = React.useState(false);
  const [unarchivingCardId, setUnarchivingCardId] = React.useState<
    number | null
  >(null);
  const archivedCards = React.useMemo(() => {
    const items: {
      card: BoardDetail["lists"][number]["cards"][number];
      listTitle: string;
    }[] = [];
    for (const list of board.lists) {
      for (const card of list.cards) {
        if (card.archivedAt) {
          items.push({ card, listTitle: list.title });
        }
      }
    }
    return items.sort((a, b) => {
      const aTime = a.card.archivedAt ? new Date(a.card.archivedAt).getTime() : 0;
      const bTime = b.card.archivedAt ? new Date(b.card.archivedAt).getTime() : 0;
      return bTime - aTime;
    });
  }, [board.lists]);
  const markedReadRef = React.useRef<Set<number>>(new Set());

  function selectCard(cardId: string | null) {
    setSelectedCardId(cardId);
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (cardId) {
      const numericId = parseCardKey(cardId);
      url.searchParams.set("card", String(numericId));
      if (
        (unreadByCard[numericId] ?? 0) > 0 &&
        !markedReadRef.current.has(numericId)
      ) {
        markedReadRef.current.add(numericId);
        void markCardNotificationsReadAction({
          boardId: board.id,
          cardId: numericId,
        }).then(() => router.refresh());
      }
    } else {
      url.searchParams.delete("card");
    }
    window.history.replaceState(null, "", url);
  }

  React.useEffect(() => {
    if (initialCardId == null) return;
    if ((unreadByCard[initialCardId] ?? 0) <= 0) return;
    if (markedReadRef.current.has(initialCardId)) return;
    markedReadRef.current.add(initialCardId);
    void markCardNotificationsReadAction({
      boardId: board.id,
      cardId: initialCardId,
    }).then(() => router.refresh());
  }, [board.id, initialCardId, router, unreadByCard]);
  const columnsRef = React.useRef(columns);
  const dragSnapshotRef = React.useRef<ColumnsState | null>(null);
  const activeDragIdRef = React.useRef<string | null>(null);
  const isDraggingRef = React.useRef(false);

  React.useEffect(() => {
    columnsRef.current = columns;
  }, [columns]);

  React.useEffect(() => {
    if (isDraggingRef.current) return;
    const next = boardToColumns(board);
    columnsRef.current = next;
    setColumns(next);
  }, [board]);

  const cardsById = React.useMemo(() => flattenCards(board), [board]);
  const listsById = React.useMemo(
    () => new Map(board.lists.map((list) => [listKey(list.id), list])),
    [board.lists],
  );

  const selectedCard = selectedCardId
    ? (cardsById.get(selectedCardId) ?? null)
    : null;

  const boardVersion =
    board.updatedAt instanceof Date
      ? board.updatedAt.toISOString()
      : String(board.updatedAt);

  const { hasRemoteUpdates, refreshNow } = useBoardFreshness({
    boardId: board.id,
    version: boardVersion,
    enabled: !readOnly,
    isPaused: selectedCard !== null,
    isDraggingRef,
    onRefresh: () => router.refresh(),
  });

  async function persistMove(next: ColumnsState, activeCardId: string) {
    let toListId: number | null = null;
    let ordered: number[] = [];

    for (const [columnId, cardIds] of Object.entries(next)) {
      if (cardIds.includes(activeCardId)) {
        toListId = parseListKey(columnId);
        ordered = cardIds.map(parseCardKey);
        break;
      }
    }

    if (toListId == null) return;

    const cardId = parseCardKey(activeCardId);
    const toPosition = ordered.indexOf(cardId);
    await moveCardAction({
      boardId: board.id,
      cardId,
      toListId,
      toPosition,
      orderedCardIdsInTargetList: ordered,
    });
  }

  function revertColumns(previous: ColumnsState) {
    columnsRef.current = previous;
    setColumns(previous);
  }

  function commitDrag() {
    const previous = dragSnapshotRef.current;
    const activeId = activeDragIdRef.current;
    const next = columnsRef.current;

    dragSnapshotRef.current = null;
    activeDragIdRef.current = null;
    isDraggingRef.current = false;

    if (readOnly || !previous || !activeId) return;
    // Column drags use list keys; card persistence is only for cards.
    if (activeId in next) return;
    if (!cardPlacementChanged(previous, next, activeId)) return;

    const fromListId = findCardColumn(previous, activeId);
    const toListId = findCardColumn(next, activeId);
    const fromList = fromListId ? listsById.get(fromListId) : null;
    const toList = toListId ? listsById.get(toListId) : null;

    if (fromList && isListTitle(fromList.title, RESOURCES_LIST_TITLE)) {
      revertColumns(previous);
      toast.error("Las tarjetas de Recursos no se pueden mover");
      return;
    }

    const draggedCard = cardsById.get(activeId);
    if (
      draggedCard &&
      isDelegateOnlyCard(draggedCard.title) &&
      !canApproveCards
    ) {
      revertColumns(previous);
      toast.error(
        `Solo un delegado puede mover ${draggedCard.title.trim()}`,
      );
      return;
    }

    if (
      toList &&
      isListTitle(toList.title, APPROVED_LIST_TITLE) &&
      !canApproveCards
    ) {
      revertColumns(previous);
      toast.error("Solo un delegado puede mover tarjetas a Aprobado");
      return;
    }

    void runBoardAction(() => persistMove(next, activeId), {
      errorMessage: "No se pudo mover la tarjeta",
      onError: () => {
        revertColumns(previous);
      },
    });
  }

  return (
    <div className="relative flex min-h-[75svh] flex-1 flex-col overflow-hidden md:min-h-0">
      {archivedCards.length > 0 && (
        <div className="flex shrink-0 items-center justify-end border-b px-4 py-1.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 gap-1.5 text-xs text-muted-foreground"
            onClick={() => setArchivedDialogOpen(true)}
          >
            <Archive className="size-3.5" />
            Archivadas ({archivedCards.length})
          </Button>
        </div>
      )}
      {hasRemoteUpdates && (
        <div
          role="status"
          className="fixed bottom-4 left-1/2 z-60 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-full border bg-background/95 px-3 py-1.5 text-sm shadow-lg backdrop-blur"
        >
          <span className="min-w-0 truncate text-muted-foreground">
            Hay cambios nuevos en el tablero
          </span>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="h-7 shrink-0 gap-1.5 rounded-full px-2.5 text-xs"
            onClick={refreshNow}
          >
            <RefreshCw className="size-3.5" />
            Actualizar
          </Button>
        </div>
      )}
      <Kanban
        value={columns}
        onValueChange={(next) => {
          if (readOnly) return;
          columnsRef.current = next;
          setColumns(next);
        }}
        onDragStart={(event) => {
          if (readOnly) return;
          isDraggingRef.current = true;
          dragSnapshotRef.current = columnsRef.current;
          activeDragIdRef.current = String(event.active.id);
        }}
        onDragEnd={() => {
          // Kanban may still apply a same-column reorder via onValueChange
          // after this user handler runs — read the final board in a microtask.
          queueMicrotask(commitDrag);
        }}
        onDragCancel={() => {
          const previous = dragSnapshotRef.current;
          dragSnapshotRef.current = null;
          activeDragIdRef.current = null;
          isDraggingRef.current = false;
          if (previous) {
            columnsRef.current = previous;
            setColumns(previous);
          }
        }}
        getItemValue={(item) => item}
      >
        <KanbanBoard className="h-full min-h-0 snap-x snap-proximity scroll-px-4 items-start gap-3 overflow-x-auto overflow-y-hidden p-4 sm:snap-none">
          {Object.entries(columns).map(([columnId, cardIds]) => {
            const list = listsById.get(columnId);
            if (!list) return null;

            return (
              <BoardKanbanColumn
                key={columnId}
                value={columnId}
                title={list.title}
                cardIds={cardIds}
                cardsById={cardsById}
                board={board}
                readOnly={readOnly}
                lockCards={isListTitle(list.title, RESOURCES_LIST_TITLE)}
                canDeleteLists={canApproveCards}
                unreadByCard={unreadByCard}
                onOpenCard={selectCard}
              />
            );
          })}
          {!readOnly && <AddListForm boardId={board.id} />}
        </KanbanBoard>
        <KanbanOverlay>
          {({ value, variant }) => {
            if (variant === "column") {
              const cardIds = columns[String(value)] ?? [];
              const list = listsById.get(String(value));
              if (!list) return null;
              return (
                <div className="flex h-auto max-h-full w-72 shrink-0 flex-col overflow-hidden rounded-lg border bg-muted/40">
                  <div className="flex shrink-0 items-center justify-between gap-2 px-3 py-2">
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <span
                        className="truncate text-sm font-semibold"
                        title={list.title}
                      >
                        {list.title}
                      </span>
                      <Badge
                        variant="secondary"
                        className="pointer-events-none shrink-0 rounded-sm"
                      >
                        {cardIds.length}
                      </Badge>
                    </div>
                  </div>
                  <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden p-0.5 px-2 pb-2">
                    {cardIds.map((id) => {
                      const card = cardsById.get(id);
                      if (!card) return null;
                      return (
                        <KanbanCardFace
                          key={id}
                          card={card}
                          unreadCount={unreadByCard[card.id] ?? 0}
                          relevant={
                            !board.competition ||
                            isCardRelevantNow(
                              card,
                              board.competition.statusPublic,
                              board.competition.statusInternal,
                            )
                          }
                        />
                      );
                    })}
                  </div>
                </div>
              );
            }

            const card = cardsById.get(String(value));
            if (!card) return null;
            return (
              <KanbanCardFace
                card={card}
                unreadCount={unreadByCard[card.id] ?? 0}
                relevant
                className="cursor-grabbing shadow-lg"
              />
            );
          }}
        </KanbanOverlay>
      </Kanban>

      <Dialog open={archivedDialogOpen} onOpenChange={setArchivedDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Tarjetas archivadas</DialogTitle>
            <DialogDescription>
              Estas tarjetas están ocultas del tablero. Puedes abrirlas o
              desarchivarlas para devolverlas a su lista.
            </DialogDescription>
          </DialogHeader>
          {archivedCards.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted-foreground">
              No hay tarjetas archivadas.
            </p>
          ) : (
            <ul className="max-h-96 space-y-2 overflow-y-auto py-1">
              {archivedCards.map(({ card, listTitle }) => {
                const canUnarchive =
                  !readOnly &&
                  (canApproveCards ||
                    (!isListTitle(listTitle, RESOURCES_LIST_TITLE) &&
                      !isDelegateOnlyCard(card.title)));
                return (
                  <li
                    key={card.id}
                    className="flex items-center justify-between gap-3 rounded-md border px-3 py-2"
                  >
                    <button
                      type="button"
                      className="min-w-0 flex-1 text-left hover:underline"
                      onClick={() => {
                        setArchivedDialogOpen(false);
                        selectCard(cardKey(card.id));
                      }}
                    >
                      <p className="truncate text-sm font-medium">
                        {card.title}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {listTitle}
                      </p>
                    </button>
                    {canUnarchive && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={unarchivingCardId === card.id}
                        onClick={async () => {
                          setUnarchivingCardId(card.id);
                          try {
                            await runBoardAction(
                              () =>
                                unarchiveCardAction({
                                  boardId: board.id,
                                  cardId: card.id,
                                }),
                              {
                                errorMessage:
                                  "No se pudo desarchivar la tarjeta",
                                onSuccess: () => router.refresh(),
                              },
                            );
                          } finally {
                            setUnarchivingCardId(null);
                          }
                        }}
                      >
                        <ArchiveRestore className="size-3.5" />
                        Desarchivar
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </DialogContent>
      </Dialog>

      <CardSpecialSectionBoundary
        title="Tarjeta"
        fallbackMessage="No se pudo abrir esta tarjeta. El tablero sigue usable; cierra e inténtalo de nuevo, o usa los adjuntos/Excel de la tarjeta cuando vuelva a cargar."
      >
        <CardDialog
          board={board}
          card={selectedCard}
          open={Boolean(selectedCard)}
          onOpenChange={(open) => {
            if (!open) selectCard(null);
          }}
          readOnly={readOnly}
          canApproveCards={canApproveCards}
          canManageSocialPublish={canManageSocialPublish}
          boardsToolsEnabled={boardsToolsEnabled}
          currentUserId={currentUserId}
        />
      </CardSpecialSectionBoundary>
    </div>
  );
}

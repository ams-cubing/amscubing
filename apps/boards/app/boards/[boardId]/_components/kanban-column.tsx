"use client";

import { Ellipsis, GripVertical, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";

import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import { Input } from "@workspace/ui/components/input";
import {
  KanbanColumn,
  KanbanColumnHandle,
  KanbanItem,
  KanbanItemHandle,
} from "@workspace/ui/components/kanban";
import { cn } from "@workspace/ui/lib/utils";

import { runBoardAction } from "@/lib/run-board-action";

import {
  createCardAction,
  createListAction,
  deleteListAction,
} from "../_actions/board-actions";
import {
  cardKey,
  isCardRelevantNow,
  parseListKey,
  type BoardCard,
  type BoardDetail,
} from "../_lib/types";
import { KanbanCardFace } from "./kanban-card-face";

interface BoardColumnProps extends Omit<
  React.ComponentProps<typeof KanbanColumn>,
  "children"
> {
  title: string;
  cardIds: string[];
  cardsById: Map<string, BoardCard>;
  board: BoardDetail;
  readOnly?: boolean;
  /** When true, cards in this column cannot be dragged. */
  lockCards?: boolean;
  canDeleteLists?: boolean;
  unreadByCard?: Record<number, number>;
  onOpenCard: (cardId: string) => void;
}

export function BoardKanbanColumn({
  value,
  title,
  cardIds,
  cardsById,
  board,
  readOnly = false,
  lockCards = false,
  canDeleteLists = false,
  unreadByCard = {},
  onOpenCard,
  className,
  ...props
}: BoardColumnProps) {
  const cardsLocked = readOnly || lockCards;
  const listId = parseListKey(String(value));
  return (
    <KanbanColumn
      value={value}
      disabled={readOnly}
      className={cn(
        "flex h-auto max-h-full w-[85vw] max-w-72 shrink-0 snap-start flex-col overflow-hidden rounded-lg border bg-muted/40 p-0 sm:w-72",
        className,
      )}
      {...props}
    >
      <div className="flex shrink-0 items-center justify-between gap-2 px-3 py-2">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span className="truncate text-sm font-semibold" title={title}>
            {title}
          </span>
          <Badge
            variant="secondary"
            className="pointer-events-none shrink-0 rounded-sm"
          >
            {cardIds.length}
          </Badge>
        </div>
        {!readOnly && (
          <div className="flex shrink-0 items-center gap-0.5">
            {canDeleteLists ? (
              <DeleteListMenu
                boardId={board.id}
                listId={listId}
                title={title}
                cardCount={cardIds.length}
              />
            ) : null}
            <KanbanColumnHandle asChild>
              <Button
                variant="ghost"
                size="icon"
                className="size-8 shrink-0"
                aria-label={`Mover lista ${title}`}
              >
                <GripVertical className="size-4" />
              </Button>
            </KanbanColumnHandle>
          </div>
        )}
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-0.5 px-2">
        {cardIds.map((id) => {
          const card = cardsById.get(id);
          if (!card) return null;
          return (
            <KanbanItem key={id} value={cardKey(card.id)} asChild>
              <KanbanCardFace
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
                onOpen={() => onOpenCard(id)}
                dragHandle={
                  !cardsLocked ? (
                    <KanbanItemHandle asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-7 shrink-0 touch-none"
                        aria-label={`Mover tarjeta ${card.title}`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <GripVertical className="size-4" />
                      </Button>
                    </KanbanItemHandle>
                  ) : undefined
                }
              />
            </KanbanItem>
          );
        })}
      </div>
      {!readOnly && (
        <div className="shrink-0 px-2 pb-2 pt-1">
          <AddCardForm
            boardId={board.id}
            listId={parseListKey(String(value))}
          />
        </div>
      )}
    </KanbanColumn>
  );
}

function DeleteListMenu({
  boardId,
  listId,
  title,
  cardCount,
}: {
  boardId: number;
  listId: number;
  title: string;
  cardCount: number;
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [pending, startTransition] = React.useTransition();

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="size-8 shrink-0"
            aria-label={`Opciones de lista ${title}`}
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <Ellipsis className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem
            variant="destructive"
            onClick={() => setOpen(true)}
          >
            Eliminar lista
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Eliminar lista</DialogTitle>
            <DialogDescription>
              Se eliminará permanentemente «{title}»
              {cardCount > 0
                ? ` y sus ${cardCount} tarjeta${cardCount === 1 ? "" : "s"}`
                : ""}
              . Esta acción no se puede deshacer.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline" disabled={pending}>
                Cancelar
              </Button>
            </DialogClose>
            <Button
              variant="destructive"
              disabled={pending}
              onClick={() => {
                startTransition(async () => {
                  const result = await runBoardAction(
                    () => deleteListAction({ boardId, listId }),
                    {
                      errorMessage: "No se pudo eliminar la lista",
                      successMessage: "Lista eliminada",
                    },
                  );
                  if (result !== undefined) {
                    setOpen(false);
                    router.refresh();
                  }
                });
              }}
            >
              {pending ? "Eliminando..." : "Eliminar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function AddCardForm({ boardId, listId }: { boardId: number; listId: number }) {
  const [open, setOpen] = React.useState(false);
  const [title, setTitle] = React.useState("");
  const [pending, startTransition] = React.useTransition();

  if (!open) {
    return (
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="justify-start text-muted-foreground"
        onClick={() => setOpen(true)}
      >
        <Plus className="size-4" />
        Añadir tarjeta
      </Button>
    );
  }

  return (
    <form
      className="flex flex-col gap-2 rounded-md border bg-background p-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (!title.trim()) return;
        startTransition(async () => {
          const result = await runBoardAction(
            () => createCardAction({ boardId, listId, title }),
            { errorMessage: "No se pudo crear la tarjeta" },
          );
          if (result !== undefined) {
            setTitle("");
            setOpen(false);
          }
        });
      }}
    >
      <Input
        autoFocus
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Título de la tarjeta"
        disabled={pending}
      />
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={pending || !title.trim()}>
          Añadir
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => {
            setOpen(false);
            setTitle("");
          }}
        >
          Cancelar
        </Button>
      </div>
    </form>
  );
}

export function AddListForm({ boardId }: { boardId: number }) {
  const [open, setOpen] = React.useState(false);
  const [title, setTitle] = React.useState("");
  const [pending, startTransition] = React.useTransition();

  if (!open) {
    return (
      <Button
        type="button"
        variant="secondary"
        className="h-fit w-[85vw] max-w-72 shrink-0 snap-start justify-start bg-muted/60 sm:w-72 text-muted-foreground hover:bg-muted"
        onClick={() => setOpen(true)}
      >
        <Plus className="size-4" />
        Añadir otra lista
      </Button>
    );
  }

  return (
    <form
      className="flex h-fit w-[85vw] max-w-72 shrink-0 snap-start flex-col gap-2 rounded-lg border bg-muted/40 p-2 sm:w-72"
      onSubmit={(event) => {
        event.preventDefault();
        if (!title.trim()) return;
        startTransition(async () => {
          const result = await runBoardAction(
            () => createListAction({ boardId, title }),
            { errorMessage: "No se pudo crear la lista" },
          );
          if (result !== undefined) {
            setTitle("");
            setOpen(false);
          }
        });
      }}
    >
      <Input
        autoFocus
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Título de la lista"
        disabled={pending}
      />
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={pending || !title.trim()}>
          Añadir lista
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => {
            setOpen(false);
            setTitle("");
          }}
        >
          Cancelar
        </Button>
      </div>
    </form>
  );
}

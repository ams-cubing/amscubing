"use client";

import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  CalendarClock,
  CheckSquare,
  ChevronDown,
  Paperclip,
  UserPlus,
} from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";

import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import {
  Editable,
  EditableArea,
  EditableInput,
  EditablePreview,
} from "@workspace/ui/components/editable";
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
import { Label } from "@workspace/ui/components/label";

import {
  APPROVED_LIST_TITLE,
  RESOURCES_LIST_TITLE,
  isListTitle,
} from "@workspace/db/board-readiness-labels";
import {
  BUDGET_FALLBACK_TUTORIAL,
  CATEGORIES_FALLBACK_SHEET,
  ORGANIZER_DUTIES_CARD_TITLE,
  SCHEDULE_FALLBACK_SHEET,
} from "@workspace/db/data/ams-board-template";

import { runBoardAction } from "@/lib/run-board-action";

import {
  addAttachmentAction,
  addCardCommentAction,
  addChecklistAction,
  addChecklistItemAction,
  archiveCardAction,
  deleteChecklistAction,
  ensureOrganizerDutiesChecklistAction,
  createLabelAction,
  deleteCardAction,
  deleteCardCommentAction,
  editCardCommentAction,
  deleteLabelAction,
  moveCardAction,
  removeAttachmentAction,
  setCardCoverAction,
  toggleCardLabelAction,
  toggleCardMemberAction,
  toggleChecklistItemAction,
  unarchiveCardAction,
  updateAttachmentAction,
  updateCardAction,
  updateLabelAction,
} from "../_actions/board-actions";
import { dueDateInputValue, formatDueDate } from "../_lib/card-format";
import type { BoardCard, BoardDetail } from "../_lib/types";
import { CardLabelsBar } from "./card-dialog/card-labels-bar";
import { CardLabelsPopover } from "./card-dialog/card-labels-popover";
import { CardAttachmentsSection } from "./card-dialog/card-attachments-section";
import { CardChecklistsSection } from "./card-dialog/card-checklists-section";
import { CardCommentsSection } from "./card-dialog/card-comments-section";
import { CardDescriptionSection } from "./card-dialog/card-description-section";
import type { DescriptionEditorHandle } from "./card-dialog/description-editor";
import {
  CardSocialPublishSection,
  isSocialPublishCard,
} from "./card-dialog/card-social-publish-section";
import {
  CardWcaUrlSection,
  isWcaWebsiteCard,
} from "./card-dialog/card-wca-url-section";
import {
  CardOrganizerRolesSection,
  isOrganizerDutiesCard,
} from "./card-dialog/card-organizer-roles-section";
import {
  CardEquipmentSection,
  isEquipmentCard,
} from "./card-dialog/card-equipment-section";
import {
  CardFinalEmailSection,
  isFinalEmailCard,
} from "./card-dialog/card-final-email-section";
import {
  CardInformativeEmailSection,
  isInformativeEmailCard,
} from "./card-dialog/card-informative-email-section";
import {
  CardMembersSection,
  type TeamPerson,
} from "./card-dialog/card-members-section";
import { CardCategoriesSection } from "./card-dialog/card-categories-schedule-section";
import { CardCompetitionDetailsSection } from "./card-dialog/card-competition-details-section";
import { CardVenuePermissionSection } from "./card-dialog/card-venue-permission-section";
import { CardScheduleSection } from "./card-dialog/card-schedule-section";
import { CardBudgetSection } from "./card-dialog/card-budget-section";
import { CardSponsorsSection } from "./card-dialog/card-sponsors-section";
import { CardIncidentsSection } from "./card-dialog/card-incidents-section";
import { CardStaffRosterSection } from "./card-dialog/card-staff-roster-section";
import {
  CardAmplifiedSectionProvider,
  CardSpecialSectionBoundary,
} from "./card-dialog/card-special-section-boundary";
import { budgetCardMode } from "../_lib/budget-cards";
import {
  isCategoriesCard,
  isScheduleCard,
} from "../_lib/categories-schedule-card";
import { isCompetitionDetailsCard } from "../_lib/competition-details-card";
import { isVenuePermissionCard } from "../_lib/venue-permission-card";
import { isDelegateOnlyCard } from "../_lib/delegate-only-card";
import { isResultsEntryCard } from "../_lib/results-entry-card";
import { staffCardMode } from "../_lib/staff-cards";
import { getCompetitionTeam } from "../_lib/team";

export function CardDialog({
  board,
  card,
  open,
  onOpenChange,
  readOnly: boardReadOnly = false,
  canApproveCards = false,
  canManageSocialPublish = false,
  boardsToolsEnabled = false,
  currentUserId = null,
}: {
  board: BoardDetail;
  card: BoardCard | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  readOnly?: boolean;
  canApproveCards?: boolean;
  canManageSocialPublish?: boolean;
  /** In-app budget/categorías/detalles/staff/emails (beta grant). */
  boardsToolsEnabled?: boolean;
  currentUserId?: string | null;
}) {
  const [title, setTitle] = React.useState(card?.title ?? "");
  const [description, setDescription] = React.useState(card?.description ?? "");
  const [descriptionDraft, setDescriptionDraft] = React.useState(
    card?.description ?? "",
  );
  const [editingDescription, setEditingDescription] = React.useState(false);
  const [showFullDescription, setShowFullDescription] = React.useState(false);
  const [pending, startTransition] = React.useTransition();
  const [newItem, setNewItem] = React.useState<Record<number, string>>({});
  const [attachmentName, setAttachmentName] = React.useState("");
  const [attachmentUrl, setAttachmentUrl] = React.useState("");
  const [checklistTitle, setChecklistTitle] = React.useState("");
  const [commentBody, setCommentBody] = React.useState("");
  const [showDates, setShowDates] = React.useState(false);
  const [labelsOpen, setLabelsOpen] = React.useState(false);
  const [editLabelId, setEditLabelId] = React.useState<number | null>(null);
  const [showChecklistForm, setShowChecklistForm] = React.useState(false);
  const [showMembers, setShowMembers] = React.useState(false);
  const [showAttachmentForm, setShowAttachmentForm] = React.useState(false);
  const [dueDate, setDueDate] = React.useState(
    dueDateInputValue(card?.dueDate),
  );
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [amplifiedTool, setAmplifiedTool] = React.useState<string | null>(null);
  const router = useRouter();

  const descriptionEditorRef = React.useRef<DescriptionEditorHandle>(null);
  const checklistInputRef = React.useRef<HTMLInputElement>(null);
  const attachmentUrlRef = React.useRef<HTMLInputElement>(null);
  React.useEffect(() => {
    setTitle(card?.title ?? "");
    setDescription(card?.description ?? "");
    setDescriptionDraft(card?.description ?? "");
    setDueDate(dueDateInputValue(card?.dueDate));
    setEditingDescription(false);
    setShowFullDescription(false);
    setNewItem({});
    setAttachmentName("");
    setAttachmentUrl("");
    setChecklistTitle("");
    setCommentBody("");
    setShowDates(false);
    setLabelsOpen(false);
    setEditLabelId(null);
    setShowChecklistForm(false);
    setShowMembers((card?.members.length ?? 0) > 0);
    setShowAttachmentForm(false);
    setDeleteOpen(false);
    setAmplifiedTool(null);
  }, [card]);

  React.useEffect(() => {
    if (!open || !card) return;
    if (card.title.trim() !== ORGANIZER_DUTIES_CARD_TITLE) return;
    if (!board.competitionId) return;

    let cancelled = false;
    void ensureOrganizerDutiesChecklistAction({
      boardId: board.id,
      cardId: card.id,
    }).then((result) => {
      if (!cancelled && result.changed) {
        router.refresh();
      }
    });

    return () => {
      cancelled = true;
    };
  }, [open, card, board.id, board.competitionId, router]);

  if (!card) return null;

  const isCardArchived = Boolean(card.archivedAt);
  const readOnly = boardReadOnly || isCardArchived;
  const labelIds = new Set(card.cardLabels.map((cl) => cl.labelId));
  const memberIds = new Set(card.members.map((m) => m.userId));
  const staffMode = staffCardMode(card.title);
  const budgetMode = budgetCardMode(card.title);
  const currentList = board.lists.find((list) => list.id === card.listId);
  const isResourcesCard = isListTitle(
    currentList?.title ?? "",
    RESOURCES_LIST_TITLE,
  );
  const isDelegateOnly = isDelegateOnlyCard(card.title);
  const delegateOnlyLocked = isDelegateOnly && !canApproveCards;
  const canToggleArchive =
    !boardReadOnly && (!isResourcesCard || canApproveCards) && !delegateOnlyLocked;
  const canMoveCard = !readOnly && !isResourcesCard && !delegateOnlyLocked;
  const checklistsReadOnly = readOnly || delegateOnlyLocked;
  const team = getCompetitionTeam(board);
  const descriptionLong = (description || card.description || "").length > 280;
  const displayDescription = description || card.description || "";
  const canEdit = !readOnly && !pending;

  function run(
    message: string,
    action: () => Promise<unknown>,
    opts?: { refresh?: boolean },
  ) {
    startTransition(async () => {
      await runBoardAction(action, {
        errorMessage: message,
        onSuccess: opts?.refresh ? () => router.refresh() : undefined,
      });
    });
  }

  function persistTitle(nextTitle: string) {
    if (readOnly) return;
    const trimmed = nextTitle.trim();
    if (!trimmed) {
      setTitle(card!.title);
      return;
    }
    if (trimmed !== card!.title) {
      setTitle(trimmed);
      run(
        "No se pudo actualizar el título",
        () =>
          updateCardAction({
            boardId: board.id,
            cardId: card!.id,
            title: trimmed,
          }),
        { refresh: true },
      );
    }
  }

  function persistDescription(nextDescription: string) {
    if (readOnly) return;
    const next = nextDescription.trim() || null;
    if (next !== (card!.description ?? null)) {
      run(
        "No se pudo actualizar la descripción",
        () =>
          updateCardAction({
            boardId: board.id,
            cardId: card!.id,
            description: next,
          }),
        { refresh: true },
      );
    }
    setDescription(next ?? "");
    setEditingDescription(false);
  }

  function saveDescription() {
    const latest =
      descriptionEditorRef.current?.getMarkdown() ?? descriptionDraft;
    setDescriptionDraft(latest);
    persistDescription(latest);
  }

  function cancelDescriptionEdit() {
    const original = card!.description ?? "";
    setDescriptionDraft(original);
    setEditingDescription(false);
  }

  function startDescriptionEdit() {
    setDescriptionDraft(card!.description ?? "");
    setEditingDescription(true);
    requestAnimationFrame(() => descriptionEditorRef.current?.focus());
  }

  function persistDueDate(value: string) {
    if (readOnly) return;
    setDueDate(value);
    run("No se pudo actualizar la fecha", () =>
      updateCardAction({
        boardId: board.id,
        cardId: card!.id,
        dueDate: value || null,
      }),
    );
  }

  function moveToList(toListId: number) {
    if (!canMoveCard) return;
    if (toListId === card!.listId) return;
    const targetList = board.lists.find((list) => list.id === toListId);
    if (!targetList) return;
    if (
      isListTitle(targetList.title, APPROVED_LIST_TITLE) &&
      !canApproveCards
    ) {
      return;
    }
    const ordered = [...targetList.cards.map((c) => c.id), card!.id];
    run(
      "No se pudo mover la tarjeta",
      () =>
        moveCardAction({
          boardId: board.id,
          cardId: card!.id,
          toListId,
          toPosition: ordered.length - 1,
          orderedCardIdsInTargetList: ordered,
        }),
      { refresh: true },
    );
  }

  function openLabelsList() {
    setEditLabelId(null);
    setLabelsOpen(true);
  }

  function openLabelEdit(labelId: number) {
    setEditLabelId(labelId);
    setLabelsOpen(true);
  }

  function handleLabelsOpenChange(open: boolean) {
    setLabelsOpen(open);
    if (!open) setEditLabelId(null);
  }

  return (
    <>
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) setAmplifiedTool(null);
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent
        onEscapeKeyDown={(event) => {
          if (amplifiedTool) {
            event.preventDefault();
            setAmplifiedTool(null);
          }
        }}
        className={
          amplifiedTool
            ? "flex h-dvh max-h-dvh w-full max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-none border-0 p-0 top-0 left-0 md:top-[50%] md:left-[50%] md:h-[min(94vh,980px)] md:max-h-[94vh] md:max-w-[calc(100%-2rem)] md:translate-x-[-50%] md:translate-y-[-50%] md:rounded-lg md:border lg:max-w-7xl"
            : "flex h-dvh max-h-dvh w-full max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-none border-0 p-0 top-0 left-0 md:top-[50%] md:left-[50%] md:h-auto md:max-h-[min(92vh,900px)] md:max-w-[calc(100%-2rem)] md:translate-x-[-50%] md:translate-y-[-50%] md:rounded-lg md:border lg:max-w-5xl"
        }
        showCloseButton
      >
        <DialogHeader className="shrink-0 border-b px-4 py-3 pr-12 sm:px-6">
          {amplifiedTool ? (
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="-ml-2"
                onClick={() => setAmplifiedTool(null)}
              >
                <ArrowLeft className="size-4" />
                Volver
              </Button>
              <span className="text-muted-foreground text-sm">/</span>
              <span className="truncate text-sm font-semibold">
                {amplifiedTool}
              </span>
              <DialogTitle className="sr-only">
                {amplifiedTool} — {card.title}
              </DialogTitle>
              <DialogDescription className="sr-only">
                Vista ampliada de {amplifiedTool}
              </DialogDescription>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
            {delegateOnlyLocked ? (
              <p className="w-full text-xs text-muted-foreground">
                Solo el delegado completa esta tarjeta.
              </p>
            ) : null}
            {!canMoveCard ? (
              <Badge
                variant="secondary"
                className="max-w-[min(100%,14rem)] min-w-0 truncate"
                title={currentList?.title ?? "Lista"}
              >
                {currentList?.title ?? "Lista"}
              </Badge>
            ) : (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="max-w-[min(100%,14rem)] min-w-0 shrink"
                    title={currentList?.title ?? "Lista"}
                  >
                    <span className="truncate">
                      {currentList?.title ?? "Lista"}
                    </span>
                    <ChevronDown className="size-4 shrink-0" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  {board.lists.map((list) => {
                    const isApprovedTarget = isListTitle(
                      list.title,
                      APPROVED_LIST_TITLE,
                    );
                    const blockedForOrganizer =
                      isApprovedTarget && !canApproveCards;
                    return (
                      <DropdownMenuItem
                        key={list.id}
                        onClick={() => moveToList(list.id)}
                        disabled={
                          list.id === card.listId ||
                          pending ||
                          blockedForOrganizer
                        }
                        title={
                          blockedForOrganizer
                            ? "Solo un delegado puede mover tarjetas a Aprobado"
                            : undefined
                        }
                      >
                        <span
                          className="block max-w-64 truncate"
                          title={list.title}
                        >
                          {list.title}
                        </span>
                      </DropdownMenuItem>
                    );
                  })}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            <DialogTitle className="sr-only">{card.title}</DialogTitle>
            <DialogDescription className="sr-only">
              Detalle de la tarjeta
            </DialogDescription>
          </div>
          )}
        </DialogHeader>

        <div
          className={
            amplifiedTool
              ? "flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
              : "flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto lg:grid lg:grid-cols-[minmax(0,1.4fr)_minmax(280px,0.85fr)] lg:overflow-hidden"
          }
        >
          <div
            className={
              amplifiedTool
                ? "min-h-0 min-w-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6"
                : "min-w-0 space-y-6 px-4 py-4 sm:px-6 lg:min-h-0 lg:overflow-y-auto"
            }
          >
            <div className={amplifiedTool ? "hidden" : "space-y-6"}>
            {isCardArchived && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
                <span>
                  Esta tarjeta está archivada y no se puede editar.
                </span>
                {canToggleArchive && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={pending}
                    onClick={() =>
                      run(
                        "No se pudo desarchivar la tarjeta",
                        () =>
                          unarchiveCardAction({
                            boardId: board.id,
                            cardId: card.id,
                          }),
                        { refresh: true },
                      )
                    }
                  >
                    <ArchiveRestore className="size-4" />
                    Desarchivar
                  </Button>
                )}
              </div>
            )}
            <div className="space-y-3">
              <Editable
                value={title}
                onValueChange={setTitle}
                onSubmit={persistTitle}
                disabled={!canEdit}
                readOnly={readOnly}
                placeholder="Título de la tarjeta"
                aria-label="Título de la tarjeta"
              >
                <EditableArea className="w-full">
                  <EditablePreview className="-mx-1 w-full text-clip whitespace-normal text-xl font-semibold wrap-anywhere md:text-xl" />
                  <EditableInput className="-mx-1 h-auto px-1 text-xl font-semibold md:text-xl" />
                </EditableArea>
              </Editable>

              {(team.length > 0 || !readOnly) && (
                <div className="flex flex-wrap gap-2">
                  {!readOnly ? (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => setShowDates(true)}
                      >
                        <CalendarClock className="size-4" />
                        Fechas
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setShowChecklistForm(true);
                          requestAnimationFrame(() =>
                            checklistInputRef.current?.focus(),
                          );
                        }}
                      >
                        <CheckSquare className="size-4" />
                        Checklist
                      </Button>
                    </>
                  ) : null}
                  {team.length > 0 && (
                    <Button
                      type="button"
                      size="sm"
                      variant={showMembers ? "default" : "secondary"}
                      aria-pressed={showMembers}
                      onClick={() => setShowMembers((v) => !v)}
                    >
                      <UserPlus className="size-4" />
                      Miembros
                    </Button>
                  )}
                  {!readOnly ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setShowAttachmentForm(true);
                        requestAnimationFrame(() =>
                          attachmentUrlRef.current?.focus(),
                        );
                      }}
                    >
                      <Paperclip className="size-4" />
                      Adjunto
                    </Button>
                  ) : null}
                  {!isCardArchived && canToggleArchive ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={pending}
                      onClick={() =>
                        startTransition(async () => {
                          await runBoardAction(
                            () =>
                              archiveCardAction({
                                boardId: board.id,
                                cardId: card.id,
                              }),
                            {
                              errorMessage: "No se pudo archivar la tarjeta",
                              onSuccess: () => {
                                onOpenChange(false);
                                router.refresh();
                              },
                            },
                          );
                        })
                      }
                    >
                      <Archive className="size-4" />
                      Archivar
                    </Button>
                  ) : null}
                  {canApproveCards && !boardReadOnly ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      disabled={pending}
                      onClick={() => setDeleteOpen(true)}
                    >
                      Eliminar
                    </Button>
                  ) : null}
                </div>
              )}
            </div>

            <CardLabelsPopover
              board={board}
              labelIds={labelIds}
              readOnly={readOnly}
              pending={pending}
              open={labelsOpen}
              editLabelId={editLabelId}
              onOpenChange={handleLabelsOpenChange}
              onToggle={(labelId, checked) =>
                run("No se pudo actualizar la etiqueta", () =>
                  toggleCardLabelAction({
                    boardId: board.id,
                    cardId: card.id,
                    labelId,
                    checked,
                  }),
                )
              }
              onCreate={(name, color) =>
                run("No se pudo crear la etiqueta", () =>
                  createLabelAction({
                    boardId: board.id,
                    cardId: card.id,
                    name,
                    color,
                  }),
                )
              }
              onUpdate={(labelId, name, color) =>
                run("No se pudo actualizar la etiqueta", () =>
                  updateLabelAction({
                    boardId: board.id,
                    labelId,
                    name,
                    color,
                  }),
                )
              }
              onDelete={(labelId) =>
                run("No se pudo eliminar la etiqueta", () =>
                  deleteLabelAction({
                    boardId: board.id,
                    labelId,
                  }),
                )
              }
            >
              <CardLabelsBar
                card={card}
                readOnly={readOnly}
                onOpenList={openLabelsList}
                onOpenEdit={openLabelEdit}
              />
            </CardLabelsPopover>

            {(showDates || card.dueDate) && (
              <div className="space-y-2">
                <Label htmlFor="card-due-date">Fecha de vencimiento</Label>
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    id="card-due-date"
                    type="date"
                    className="w-auto"
                    value={dueDate}
                    onChange={(e) => persistDueDate(e.target.value)}
                    disabled={!canEdit}
                    readOnly={readOnly}
                  />
                  {dueDate && !readOnly && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => persistDueDate("")}
                    >
                      Quitar
                    </Button>
                  )}
                </div>
              </div>
            )}

            {showMembers && team.length > 0 && (
              <CardMembersSection
                card={card}
                team={team}
                memberIds={memberIds}
                readOnly={readOnly}
                onToggle={(userId, checked) =>
                  run(
                    "No se pudo actualizar el miembro",
                    () =>
                      toggleCardMemberAction({
                        boardId: board.id,
                        cardId: card.id,
                        userId,
                        checked,
                      }),
                    { refresh: true },
                  )
                }
              />
            )}

            <CardDescriptionSection
              description={displayDescription}
              descriptionDraft={descriptionDraft}
              descriptionLong={descriptionLong}
              showFullDescription={showFullDescription}
              editingDescription={editingDescription}
              pending={pending}
              readOnly={readOnly}
              editorRef={descriptionEditorRef}
              onEdit={startDescriptionEdit}
              onDraftChange={setDescriptionDraft}
              onSave={saveDescription}
              onCancel={cancelDescriptionEdit}
              onToggleFull={() => setShowFullDescription((v) => !v)}
              onOpenAttachments={() => {
                setShowAttachmentForm(true);
                requestAnimationFrame(() => attachmentUrlRef.current?.focus());
              }}
            />

            <CardChecklistsSection
              card={card}
              checklistTitle={checklistTitle}
              showChecklistForm={showChecklistForm}
              newItem={newItem}
              checklistInputRef={checklistInputRef}
              readOnly={checklistsReadOnly}
              onChecklistTitleChange={setChecklistTitle}
              onShowChecklistForm={setShowChecklistForm}
              onNewItemChange={setNewItem}
              onAddChecklist={() =>
                run("No se pudo crear la checklist", async () => {
                  await addChecklistAction({
                    boardId: board.id,
                    cardId: card.id,
                    title: checklistTitle || "Checklist",
                  });
                  setChecklistTitle("");
                  setShowChecklistForm(false);
                })
              }
              onToggleItem={(itemId, done) =>
                run(
                  "No se pudo actualizar el ítem",
                  () =>
                    toggleChecklistItemAction({
                      boardId: board.id,
                      itemId,
                      done,
                    }),
                  { refresh: true },
                )
              }
              onAddItem={(checklistId, value) =>
                run("No se pudo añadir el ítem", async () => {
                  await addChecklistItemAction({
                    boardId: board.id,
                    checklistId,
                    title: value,
                  });
                  setNewItem((prev) => ({ ...prev, [checklistId]: "" }));
                })
              }
              onDeleteChecklist={(checklistId) =>
                run("No se pudo eliminar la checklist", () =>
                  deleteChecklistAction({
                    boardId: board.id,
                    checklistId,
                  }),
                )
              }
            />
            </div>

            <CardAmplifiedSectionProvider
              amplifiedTitle={amplifiedTool}
              onAmplifiedTitleChange={setAmplifiedTool}
            >
            {isOrganizerDutiesCard(card.title) ? (
              <CardSpecialSectionBoundary title="Roles de organizadores">
                <CardOrganizerRolesSection
                  board={board}
                  cardId={card.id}
                  readOnly={readOnly}
                />
              </CardSpecialSectionBoundary>
            ) : null}

            {isWcaWebsiteCard(card.title) ? (
              <CardSpecialSectionBoundary title="URL WCA">
                <CardWcaUrlSection
                  board={board}
                  cardId={card.id}
                  readOnly={readOnly}
                />
              </CardSpecialSectionBoundary>
            ) : null}

            {isSocialPublishCard(card.title) ? (
              <CardSpecialSectionBoundary title="Publicación redes">
                <CardSocialPublishSection
                  board={board}
                  cardId={card.id}
                  readOnly={readOnly}
                  canManageSocialPublish={canManageSocialPublish}
                />
              </CardSpecialSectionBoundary>
            ) : null}

            {isEquipmentCard(card.title) ? (
              <CardSpecialSectionBoundary title="Equipo">
                <CardEquipmentSection
                  board={board}
                  cardId={card.id}
                  readOnly={readOnly}
                  isDelegate={canApproveCards}
                />
              </CardSpecialSectionBoundary>
            ) : null}

            {boardsToolsEnabled && isInformativeEmailCard(card.title) ? (
              <CardSpecialSectionBoundary title="Correo informativo">
                <CardInformativeEmailSection
                  board={board}
                  cardId={card.id}
                  readOnly={readOnly}
                />
              </CardSpecialSectionBoundary>
            ) : null}

            {boardsToolsEnabled && isFinalEmailCard(card.title) ? (
              <CardSpecialSectionBoundary title="Correo de agradecimiento">
                <CardFinalEmailSection
                  board={board}
                  cardId={card.id}
                  readOnly={readOnly}
                />
              </CardSpecialSectionBoundary>
            ) : null}

            {boardsToolsEnabled && isCategoriesCard(card.title) ? (
              <CardSpecialSectionBoundary
                title="Categorías"
                fallbackLinks={
                  card.title.trim() === "Categorías y Horario"
                    ? [CATEGORIES_FALLBACK_SHEET, SCHEDULE_FALLBACK_SHEET]
                    : [CATEGORIES_FALLBACK_SHEET]
                }
              >
                <CardCategoriesSection
                  board={board}
                  cardId={card.id}
                  readOnly={readOnly}
                />
              </CardSpecialSectionBoundary>
            ) : null}

            {boardsToolsEnabled && isScheduleCard(card.title) ? (
              <CardSpecialSectionBoundary
                title="Horario"
                fallbackLinks={[SCHEDULE_FALLBACK_SHEET]}
              >
                <CardScheduleSection
                  board={board}
                  cardId={card.id}
                  readOnly={readOnly}
                />
              </CardSpecialSectionBoundary>
            ) : null}

            {boardsToolsEnabled && isCompetitionDetailsCard(card.title) ? (
              <CardSpecialSectionBoundary title="Detalles">
                <CardCompetitionDetailsSection
                  board={board}
                  cardId={card.id}
                  readOnly={readOnly}
                />
              </CardSpecialSectionBoundary>
            ) : null}

            {boardsToolsEnabled && isVenuePermissionCard(card.title) ? (
              <CardSpecialSectionBoundary title="Datos de la sede">
                <CardVenuePermissionSection
                  board={board}
                  cardId={card.id}
                  readOnly={readOnly}
                />
              </CardSpecialSectionBoundary>
            ) : null}

            {boardsToolsEnabled && staffMode ? (
              <CardSpecialSectionBoundary title="Staff">
                <CardStaffRosterSection
                  board={board}
                  cardId={card.id}
                  mode={staffMode}
                  readOnly={readOnly}
                />
              </CardSpecialSectionBoundary>
            ) : null}

            {isResultsEntryCard(card.title) ? (
              <CardSpecialSectionBoundary
                title="Incidentes"
                fallbackLinks={
                  board.competition?.incidentsSheetUrl
                    ? [
                        {
                          name: "Excel de incidentes",
                          url: board.competition.incidentsSheetUrl,
                        },
                      ]
                    : []
                }
              >
                <CardIncidentsSection
                  board={board}
                  cardId={card.id}
                  readOnly={readOnly}
                />
              </CardSpecialSectionBoundary>
            ) : null}

            {boardsToolsEnabled && budgetMode && budgetMode !== "sponsors" ? (
              <CardSpecialSectionBoundary
                title="Presupuesto"
                fallbackLinks={[BUDGET_FALLBACK_TUTORIAL]}
              >
                <CardBudgetSection
                  board={board}
                  cardId={card.id}
                  mode={budgetMode}
                  readOnly={readOnly}
                  isDelegate={canApproveCards}
                />
              </CardSpecialSectionBoundary>
            ) : null}

            {boardsToolsEnabled && budgetMode === "sponsors" ? (
              <CardSpecialSectionBoundary title="Patrocinios">
                <CardSponsorsSection
                  board={board}
                  cardId={card.id}
                  readOnly={readOnly}
                />
              </CardSpecialSectionBoundary>
            ) : null}
            </CardAmplifiedSectionProvider>

            <div className={amplifiedTool ? "hidden" : undefined}>
            <CardAttachmentsSection
              boardId={board.id}
              card={card}
              showAttachmentForm={showAttachmentForm}
              attachmentName={attachmentName}
              attachmentUrl={attachmentUrl}
              pending={pending}
              readOnly={readOnly}
              attachmentUrlRef={attachmentUrlRef}
              onNameChange={setAttachmentName}
              onUrlChange={setAttachmentUrl}
              onHideForm={() => setShowAttachmentForm(false)}
              onShowForm={() => {
                setShowAttachmentForm(true);
                requestAnimationFrame(() => attachmentUrlRef.current?.focus());
              }}
              onRemove={(attachmentId) =>
                run("No se pudo eliminar el adjunto", () =>
                  removeAttachmentAction({
                    boardId: board.id,
                    attachmentId,
                  }),
                )
              }
              onUpdate={(attachmentId, name, url) =>
                run("No se pudo actualizar el adjunto", () =>
                  updateAttachmentAction({
                    boardId: board.id,
                    attachmentId,
                    name,
                    url,
                  }),
                )
              }
              onSetCover={(url) =>
                run("No se pudo establecer la portada", () =>
                  setCardCoverAction({
                    boardId: board.id,
                    cardId: card.id,
                    coverUrl: url,
                  }),
                )
              }
              onClearCover={() =>
                run("No se pudo quitar la portada", () =>
                  setCardCoverAction({
                    boardId: board.id,
                    cardId: card.id,
                    coverUrl: null,
                  }),
                )
              }
              onAdd={() =>
                run("No se pudo añadir el adjunto", async () => {
                  await addAttachmentAction({
                    boardId: board.id,
                    cardId: card.id,
                    name: attachmentName,
                    url: attachmentUrl,
                  });
                  setAttachmentName("");
                  setAttachmentUrl("");
                  setShowAttachmentForm(false);
                })
              }
            />
            </div>
          </div>

          <div className={amplifiedTool ? "hidden" : "contents"}>
          <CardCommentsSection
            card={card}
            team={team}
            currentUserId={currentUserId}
            commentBody={commentBody}
            pending={pending}
            onCommentBodyChange={setCommentBody}
            onDelete={(commentId) =>
              run(
                "No se pudo eliminar el comentario",
                () =>
                  deleteCardCommentAction({
                    boardId: board.id,
                    commentId,
                  }),
                { refresh: true },
              )
            }
            onEdit={(commentId, body) =>
              run(
                "No se pudo editar el comentario",
                () =>
                  editCardCommentAction({
                    boardId: board.id,
                    commentId,
                    body,
                  }),
                { refresh: true },
              )
            }
            onAdd={() =>
              run(
                "No se pudo publicar el comentario",
                async () => {
                  await addCardCommentAction({
                    boardId: board.id,
                    cardId: card.id,
                    body: commentBody,
                  });
                  setCommentBody("");
                },
                { refresh: true },
              )
            }
          />
          </div>
        </div>
      </DialogContent>
    </Dialog>

    <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Eliminar tarjeta</DialogTitle>
          <DialogDescription>
            Se eliminará permanentemente «{card.title}» y todo su contenido.
            Esta acción no se puede deshacer.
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
                  () =>
                    deleteCardAction({
                      boardId: board.id,
                      cardId: card.id,
                    }),
                  {
                    errorMessage: "No se pudo eliminar la tarjeta",
                    successMessage: "Tarjeta eliminada",
                  },
                );
                if (result !== undefined) {
                  setDeleteOpen(false);
                  onOpenChange(false);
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

export { formatDueDate };

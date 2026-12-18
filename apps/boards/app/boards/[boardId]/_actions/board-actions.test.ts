import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  getBoardMocks,
  mockAuthenticatedUser,
  mockBoardAccessAllowed,
  resetBoardMocks,
  unauthorizedError,
} from "@/test/setup-server-mocks";

import {
  addCardCommentAction,
  archiveCardAction,
  createLabelAction,
  deleteCardAction,
  deleteCardCommentAction,
  deleteChecklistAction,
  deleteLabelAction,
  deleteListAction,
  moveCardAction,
  removeAttachmentAction,
  setCardCoverAction,
  toggleCardLabelAction,
  toggleChecklistItemAction,
  unarchiveCardAction,
  updateAttachmentAction,
  updateCardAction,
} from "@/app/boards/[boardId]/_actions/board-actions";

const boardId = 10;
const foreignBoardId = 99;

function cardOnBoard(
  cardId: number,
  overrides: {
    title?: string;
    listId?: number;
    listTitle?: string;
    boardId?: number;
  } = {},
) {
  return {
    id: cardId,
    title: overrides.title ?? "Tarea",
    listId: overrides.listId ?? 1,
    list: {
      title: overrides.listTitle ?? "Por hacer",
      boardId: overrides.boardId ?? boardId,
    },
  };
}

beforeEach(() => {
  resetBoardMocks();
});

describe("board-actions authz", () => {
  it("rejects unauthenticated callers via unauthorized()", async () => {
    const { getSession, unauthorized, dbInsert } = getBoardMocks();
    getSession.mockResolvedValue(null);

    await expect(
      createLabelAction({
        boardId,
        name: "Urgente",
        color: "#ff0000",
      }),
    ).rejects.toThrow(unauthorizedError);

    expect(unauthorized).toHaveBeenCalled();
    expect(dbInsert).not.toHaveBeenCalled();
  });

  it("rejects users without board access", async () => {
    const { canAccessBoard, isBoardArchived, dbInsert } = getBoardMocks();
    mockAuthenticatedUser();
    canAccessBoard.mockResolvedValue(false);
    isBoardArchived.mockResolvedValue(false);

    await expect(
      createLabelAction({
        boardId,
        name: "Urgente",
        color: "#ff0000",
      }),
    ).rejects.toThrow("No tienes acceso a este tablero");

    expect(dbInsert).not.toHaveBeenCalled();
  });

  it("rejects edits on archived boards", async () => {
    const { canAccessBoard, isBoardArchived, dbInsert } = getBoardMocks();
    mockAuthenticatedUser();
    canAccessBoard.mockResolvedValue(true);
    isBoardArchived.mockResolvedValue(true);

    await expect(
      createLabelAction({
        boardId,
        name: "Urgente",
        color: "#ff0000",
      }),
    ).rejects.toThrow("Este tablero está archivado y no se puede editar");

    expect(dbInsert).not.toHaveBeenCalled();
  });
});

describe("createLabelAction", () => {
  beforeEach(() => {
    mockAuthenticatedUser();
    mockBoardAccessAllowed();
  });

  it("creates a label and revalidates the board path", async () => {
    const { dbInsert, revalidatePath } = getBoardMocks();
    dbInsert.mockReturnValue({
      values: vi.fn().mockReturnValue({
        returning: vi
          .fn()
          .mockResolvedValue([
            { id: 5, boardId, name: "Urgente", color: "#ff0000" },
          ]),
      }),
    });

    const label = await createLabelAction({
      boardId,
      name: "Urgente",
      color: "#ff0000",
    });

    expect(label).toEqual({
      id: 5,
      boardId,
      name: "Urgente",
      color: "#ff0000",
    });
    expect(dbInsert).toHaveBeenCalled();
    expect(revalidatePath).toHaveBeenCalledWith(`/boards/${boardId}`);
  });

  it("rejects empty label names", async () => {
    const { dbInsert } = getBoardMocks();
    await expect(
      createLabelAction({
        boardId,
        name: "   ",
        color: "#ff0000",
      }),
    ).rejects.toThrow("El nombre de la etiqueta es obligatorio");

    expect(dbInsert).not.toHaveBeenCalled();
  });

  it("rejects invalid label colors", async () => {
    const { dbInsert } = getBoardMocks();
    await expect(
      createLabelAction({
        boardId,
        name: "Urgente",
        color: "red",
      }),
    ).rejects.toThrow("Color de etiqueta no válido");

    expect(dbInsert).not.toHaveBeenCalled();
  });
});

describe("deleteLabelAction", () => {
  beforeEach(() => {
    mockAuthenticatedUser();
    mockBoardAccessAllowed();
  });

  it("deletes an existing label", async () => {
    const { findFirstLabel, dbDelete, revalidatePath } = getBoardMocks();
    findFirstLabel.mockResolvedValue({
      id: 3,
      boardId,
      name: "Urgente",
      color: "#ff0000",
    });
    dbDelete.mockReturnValue({
      where: vi.fn().mockResolvedValue(undefined),
    });

    await deleteLabelAction({ boardId, labelId: 3 });

    expect(dbDelete).toHaveBeenCalled();
    expect(revalidatePath).toHaveBeenCalledWith(`/boards/${boardId}`);
  });

  it("throws when the label does not exist", async () => {
    const { findFirstLabel, dbDelete } = getBoardMocks();
    findFirstLabel.mockResolvedValue(null);

    await expect(deleteLabelAction({ boardId, labelId: 99 })).rejects.toThrow(
      "Etiqueta no encontrada",
    );

    expect(dbDelete).not.toHaveBeenCalled();
  });
});

describe("deleteCardAction", () => {
  const cardId = 20;

  beforeEach(() => {
    mockBoardAccessAllowed();
  });

  it("rejects non-delegates", async () => {
    const { findFirstCard, dbDelete } = getBoardMocks();
    mockAuthenticatedUser({ role: "user" });

    await expect(deleteCardAction({ boardId, cardId })).rejects.toThrow(
      "Solo un delegado puede eliminar tarjetas",
    );

    expect(findFirstCard).not.toHaveBeenCalled();
    expect(dbDelete).not.toHaveBeenCalled();
  });

  it("rejects cards on another board", async () => {
    const { findFirstCard, dbDelete } = getBoardMocks();
    mockAuthenticatedUser({ role: "delegate" });
    findFirstCard.mockResolvedValue(
      cardOnBoard(cardId, { boardId: foreignBoardId }),
    );

    await expect(deleteCardAction({ boardId, cardId })).rejects.toThrow(
      "Tarjeta no encontrada",
    );

    expect(dbDelete).not.toHaveBeenCalled();
  });

  it("deletes a card for delegates", async () => {
    const { findFirstCard, dbDelete, revalidatePath } = getBoardMocks();
    mockAuthenticatedUser({ role: "delegate" });
    findFirstCard.mockResolvedValue(cardOnBoard(cardId));
    dbDelete.mockReturnValue({
      where: vi.fn().mockResolvedValue(undefined),
    });

    await deleteCardAction({ boardId, cardId });

    expect(dbDelete).toHaveBeenCalled();
    expect(revalidatePath).toHaveBeenCalledWith(`/boards/${boardId}`);
  });
});

describe("deleteListAction", () => {
  const listId = 30;

  beforeEach(() => {
    mockBoardAccessAllowed();
  });

  it("rejects non-delegates", async () => {
    const { findFirstBoardList, dbDelete } = getBoardMocks();
    mockAuthenticatedUser({ role: "user" });

    await expect(deleteListAction({ boardId, listId })).rejects.toThrow(
      "Solo un delegado puede eliminar listas",
    );

    expect(findFirstBoardList).not.toHaveBeenCalled();
    expect(dbDelete).not.toHaveBeenCalled();
  });

  it("rejects lists on another board", async () => {
    const { findFirstBoardList, dbDelete } = getBoardMocks();
    mockAuthenticatedUser({ role: "delegate" });
    findFirstBoardList.mockResolvedValue(null);

    await expect(deleteListAction({ boardId, listId })).rejects.toThrow(
      "Lista no encontrada",
    );

    expect(dbDelete).not.toHaveBeenCalled();
  });

  it("deletes a list for delegates", async () => {
    const { findFirstBoardList, dbDelete, revalidatePath } = getBoardMocks();
    mockAuthenticatedUser({ role: "delegate" });
    findFirstBoardList.mockResolvedValue({
      id: listId,
      boardId,
      title: "Por hacer",
    });
    dbDelete.mockReturnValue({
      where: vi.fn().mockResolvedValue(undefined),
    });

    await deleteListAction({ boardId, listId });

    expect(dbDelete).toHaveBeenCalled();
    expect(revalidatePath).toHaveBeenCalledWith(`/boards/${boardId}`);
  });
});

describe("moveCardAction", () => {
  const cardId = 20;
  const toListId = 30;

  beforeEach(() => {
    mockAuthenticatedUser();
    mockBoardAccessAllowed();
  });

  it("throws when the card is missing", async () => {
    const { findFirstCard, dbUpdate } = getBoardMocks();
    findFirstCard.mockResolvedValue(null);

    await expect(
      moveCardAction({
        boardId,
        cardId,
        toListId,
        toPosition: 0,
        orderedCardIdsInTargetList: [cardId],
      }),
    ).rejects.toThrow("Tarjeta no encontrada");

    expect(dbUpdate).not.toHaveBeenCalled();
  });

  it("throws when the target list is not on the board", async () => {
    const { findFirstCard, findFirstBoardList, dbUpdate } = getBoardMocks();
    findFirstCard.mockResolvedValue(cardOnBoard(cardId));
    findFirstBoardList.mockResolvedValue(null);

    await expect(
      moveCardAction({
        boardId,
        cardId,
        toListId,
        toPosition: 0,
        orderedCardIdsInTargetList: [cardId],
      }),
    ).rejects.toThrow("Lista no encontrada");

    expect(dbUpdate).not.toHaveBeenCalled();
  });

  it("moves the card and revalidates the board path", async () => {
    const {
      findFirstCard,
      findFirstBoardList,
      findFirstBoard,
      dbUpdate,
      revalidatePath,
    } = getBoardMocks();
    findFirstCard.mockResolvedValue(cardOnBoard(cardId));
    findFirstBoardList.mockResolvedValue({
      id: toListId,
      boardId,
      title: "En progreso",
    });
    findFirstBoard.mockResolvedValue({
      competitionId: null,
      name: "Tablero",
      competition: null,
    });
    dbUpdate.mockReturnValue({
      set: vi.fn().mockReturnValue({
        where: vi.fn().mockResolvedValue(undefined),
      }),
    });

    await moveCardAction({
      boardId,
      cardId,
      toListId,
      toPosition: 0,
      orderedCardIdsInTargetList: [cardId],
    });

    expect(dbUpdate).toHaveBeenCalled();
    expect(revalidatePath).toHaveBeenCalledWith(`/boards/${boardId}`);
  });

  it("rejects moving cards that are in the Recursos list", async () => {
    const { findFirstCard, findFirstBoardList, dbUpdate } = getBoardMocks();
    findFirstCard.mockResolvedValue(
      cardOnBoard(cardId, { listTitle: "Recursos" }),
    );
    findFirstBoardList.mockResolvedValue({
      id: toListId,
      boardId,
      title: "Hecho",
    });

    await expect(
      moveCardAction({
        boardId,
        cardId,
        toListId,
        toPosition: 0,
        orderedCardIdsInTargetList: [cardId],
      }),
    ).rejects.toThrow("Las tarjetas de Recursos no se pueden mover");

    expect(dbUpdate).not.toHaveBeenCalled();
  });

  it("rejects non-delegates moving cards to Aprobado", async () => {
    const { findFirstCard, findFirstBoardList, dbUpdate } = getBoardMocks();
    mockAuthenticatedUser({ role: "user" });
    findFirstCard.mockResolvedValue(cardOnBoard(cardId));
    findFirstBoardList.mockResolvedValue({
      id: toListId,
      boardId,
      title: "Aprobado",
    });

    await expect(
      moveCardAction({
        boardId,
        cardId,
        toListId,
        toPosition: 0,
        orderedCardIdsInTargetList: [cardId],
      }),
    ).rejects.toThrow("Solo un delegado puede mover tarjetas a Aprobado");

    expect(dbUpdate).not.toHaveBeenCalled();
  });

  it("allows delegates to move cards to Aprobado", async () => {
    const {
      findFirstCard,
      findFirstBoardList,
      findFirstBoard,
      dbUpdate,
      maybeConfirmVenueFromApprovedCard,
    } = getBoardMocks();
    mockAuthenticatedUser({ role: "delegate" });
    findFirstCard.mockResolvedValue(cardOnBoard(cardId));
    findFirstBoardList.mockResolvedValue({
      id: toListId,
      boardId,
      title: "Aprobado",
    });
    findFirstBoard.mockResolvedValue({
      competitionId: null,
      name: "Tablero",
      competition: null,
    });
    dbUpdate.mockReturnValue({
      set: vi.fn().mockReturnValue({
        where: vi.fn().mockResolvedValue(undefined),
      }),
    });

    await moveCardAction({
      boardId,
      cardId,
      toListId,
      toPosition: 0,
      orderedCardIdsInTargetList: [cardId],
    });

    expect(dbUpdate).toHaveBeenCalled();
    expect(maybeConfirmVenueFromApprovedCard).not.toHaveBeenCalled();
  });

  it("confirms venue when a delegate approves Permiso de sede", async () => {
    const {
      findFirstCard,
      findFirstBoardList,
      findFirstBoard,
      dbUpdate,
      maybeConfirmVenueFromApprovedCard,
      maybeNotifyReadinessSuggestion,
    } = getBoardMocks();
    mockAuthenticatedUser({ role: "delegate" });
    findFirstCard.mockResolvedValue(
      cardOnBoard(cardId, { title: "Permiso de sede" }),
    );
    findFirstBoardList.mockResolvedValue({
      id: toListId,
      boardId,
      title: "Aprobado",
    });
    findFirstBoard.mockResolvedValue({
      competitionId: 42,
      name: "Tablero",
      competition: { id: 42, city: "Puebla" },
    });
    dbUpdate.mockReturnValue({
      set: vi.fn().mockReturnValue({
        where: vi.fn().mockResolvedValue(undefined),
      }),
    });
    maybeConfirmVenueFromApprovedCard.mockResolvedValue(true);

    await moveCardAction({
      boardId,
      cardId,
      toListId,
      toPosition: 0,
      orderedCardIdsInTargetList: [cardId],
    });

    expect(maybeConfirmVenueFromApprovedCard).toHaveBeenCalledWith(
      expect.objectContaining({
        boardId,
        cardTitle: "Permiso de sede",
        actorId: "user-1",
      }),
    );
    expect(maybeNotifyReadinessSuggestion).toHaveBeenCalledWith(
      boardId,
      "user-1",
      expect.any(Object),
    );
  });
});

describe("updateCardAction", () => {
  beforeEach(() => {
    mockAuthenticatedUser();
    mockBoardAccessAllowed();
  });

  it("updates card fields and revalidates", async () => {
    const { findFirstCard, dbUpdate, revalidatePath } = getBoardMocks();
    findFirstCard.mockResolvedValue(cardOnBoard(7));
    dbUpdate.mockReturnValue({
      set: vi.fn().mockReturnValue({
        where: vi.fn().mockResolvedValue(undefined),
      }),
    });

    await updateCardAction({
      boardId,
      cardId: 7,
      title: "Nuevo título",
    });

    expect(dbUpdate).toHaveBeenCalled();
    expect(revalidatePath).toHaveBeenCalledWith(`/boards/${boardId}`);
  });
});

describe("cross-board resource ownership", () => {
  beforeEach(() => {
    mockAuthenticatedUser();
    mockBoardAccessAllowed();
  });

  it("rejects updateCardAction for a card on another board", async () => {
    const { findFirstCard, dbUpdate } = getBoardMocks();
    findFirstCard.mockResolvedValue(
      cardOnBoard(7, { boardId: foreignBoardId }),
    );

    await expect(
      updateCardAction({
        boardId,
        cardId: 7,
        title: "Hacked",
      }),
    ).rejects.toThrow("Tarjeta no encontrada");

    expect(dbUpdate).not.toHaveBeenCalled();
  });

  it("rejects moveCardAction when the source card is on another board", async () => {
    const { findFirstCard, dbUpdate } = getBoardMocks();
    findFirstCard.mockResolvedValue(
      cardOnBoard(20, { boardId: foreignBoardId }),
    );

    await expect(
      moveCardAction({
        boardId,
        cardId: 20,
        toListId: 30,
        toPosition: 0,
        orderedCardIdsInTargetList: [20],
      }),
    ).rejects.toThrow("Tarjeta no encontrada");

    expect(dbUpdate).not.toHaveBeenCalled();
  });

  it("rejects moveCardAction when ordered ids include a foreign card", async () => {
    const { findFirstCard, findFirstBoardList, dbUpdate } = getBoardMocks();
    findFirstCard
      .mockResolvedValueOnce(cardOnBoard(20))
      .mockResolvedValueOnce(cardOnBoard(21, { boardId: foreignBoardId }));
    findFirstBoardList.mockResolvedValue({
      id: 30,
      boardId,
      title: "En progreso",
    });

    await expect(
      moveCardAction({
        boardId,
        cardId: 20,
        toListId: 30,
        toPosition: 0,
        orderedCardIdsInTargetList: [20, 21],
      }),
    ).rejects.toThrow("Tarjeta no encontrada");

    expect(dbUpdate).not.toHaveBeenCalled();
  });

  it("rejects updateAttachmentAction for an attachment on another board", async () => {
    const { findFirstAttachment, dbUpdate } = getBoardMocks();
    findFirstAttachment.mockResolvedValue({
      id: 5,
      cardId: 1,
      name: "file",
      url: "https://example.com",
      card: { id: 1, list: { boardId: foreignBoardId } },
    });

    await expect(
      updateAttachmentAction({
        boardId,
        attachmentId: 5,
        name: "file",
        url: "https://evil.example",
      }),
    ).rejects.toThrow("Adjunto no encontrado");

    expect(dbUpdate).not.toHaveBeenCalled();
  });

  it("rejects removeAttachmentAction for an attachment on another board", async () => {
    const { findFirstAttachment, dbDelete } = getBoardMocks();
    findFirstAttachment.mockResolvedValue({
      id: 5,
      cardId: 1,
      name: "file",
      url: "https://example.com",
      card: { id: 1, list: { boardId: foreignBoardId } },
    });

    await expect(
      removeAttachmentAction({ boardId, attachmentId: 5 }),
    ).rejects.toThrow("Adjunto no encontrado");

    expect(dbDelete).not.toHaveBeenCalled();
  });

  it("rejects toggleChecklistItemAction for an item on another board", async () => {
    const { findFirstChecklistItem, dbUpdate } = getBoardMocks();
    findFirstChecklistItem.mockResolvedValue({
      id: 8,
      checklistId: 2,
      title: "Paso",
      done: false,
      checklist: {
        id: 2,
        card: { id: 1, list: { boardId: foreignBoardId } },
      },
    });

    await expect(
      toggleChecklistItemAction({ boardId, itemId: 8, done: true }),
    ).rejects.toThrow("Elemento de checklist no encontrado");

    expect(dbUpdate).not.toHaveBeenCalled();
  });

  it("rejects deleteChecklistAction for a checklist on another board", async () => {
    const { findFirstChecklist, dbDelete } = getBoardMocks();
    findFirstChecklist.mockResolvedValue({
      id: 4,
      cardId: 1,
      title: "Checklist",
      card: { id: 1, list: { boardId: foreignBoardId } },
    });

    await expect(
      deleteChecklistAction({ boardId, checklistId: 4 }),
    ).rejects.toThrow("Checklist no encontrado");

    expect(dbDelete).not.toHaveBeenCalled();
  });

  it("rejects addCardCommentAction for a card on another board", async () => {
    const { findFirstCard, dbInsert } = getBoardMocks();
    findFirstCard.mockResolvedValue(
      cardOnBoard(7, { boardId: foreignBoardId }),
    );

    await expect(
      addCardCommentAction({
        boardId,
        cardId: 7,
        body: "comentario",
      }),
    ).rejects.toThrow("Tarjeta no encontrada");

    expect(dbInsert).not.toHaveBeenCalled();
  });

  it("rejects deleteCardCommentAction for a comment on another board", async () => {
    const { findFirstComment, dbDelete } = getBoardMocks();
    findFirstComment.mockResolvedValue({
      id: 9,
      cardId: 1,
      authorId: "user-1",
      body: "hola",
      card: { id: 1, list: { boardId: foreignBoardId } },
    });

    await expect(
      deleteCardCommentAction({ boardId, commentId: 9 }),
    ).rejects.toThrow("Comentario no encontrado");

    expect(dbDelete).not.toHaveBeenCalled();
  });

  it("rejects toggleCardLabelAction when the card is on another board", async () => {
    const { findFirstCard, findFirstLabel, dbInsert, dbDelete } =
      getBoardMocks();
    findFirstCard.mockResolvedValue(
      cardOnBoard(7, { boardId: foreignBoardId }),
    );
    findFirstLabel.mockResolvedValue({
      id: 3,
      boardId,
      name: "Urgente",
      color: "#ff0000",
    });

    await expect(
      toggleCardLabelAction({
        boardId,
        cardId: 7,
        labelId: 3,
        checked: true,
      }),
    ).rejects.toThrow("Tarjeta no encontrada");

    expect(dbInsert).not.toHaveBeenCalled();
    expect(dbDelete).not.toHaveBeenCalled();
  });

  it("rejects toggleCardLabelAction when the label is on another board", async () => {
    const { findFirstCard, findFirstLabel, dbInsert, dbDelete } =
      getBoardMocks();
    findFirstCard.mockResolvedValue(cardOnBoard(7));
    findFirstLabel.mockResolvedValue(null);

    await expect(
      toggleCardLabelAction({
        boardId,
        cardId: 7,
        labelId: 3,
        checked: true,
      }),
    ).rejects.toThrow("Etiqueta no encontrada");

    expect(dbInsert).not.toHaveBeenCalled();
    expect(dbDelete).not.toHaveBeenCalled();
  });

  it("clears cover when removing the cover attachment", async () => {
    mockAuthenticatedUser();
    mockBoardAccessAllowed();
    const { findFirstAttachment, dbDelete, dbUpdate, revalidatePath } =
      getBoardMocks();
    findFirstAttachment.mockResolvedValue({
      id: 5,
      cardId: 7,
      name: "flyer.png",
      url: "https://utfs.io/f/flyer.png",
      card: { id: 7, list: { boardId } },
    });
    const deleteWhere = vi.fn().mockResolvedValue(undefined);
    dbDelete.mockReturnValue({ where: deleteWhere });
    const updateWhere = vi.fn().mockResolvedValue(undefined);
    const set = vi.fn().mockReturnValue({ where: updateWhere });
    dbUpdate.mockReturnValue({ set });

    await removeAttachmentAction({ boardId, attachmentId: 5 });

    expect(deleteWhere).toHaveBeenCalled();
    expect(set).toHaveBeenCalledWith({ coverUrl: null });
    expect(revalidatePath).toHaveBeenCalledWith(`/boards/${boardId}`);
  });

  it("sets cover from an attachment on the card", async () => {
    mockAuthenticatedUser();
    mockBoardAccessAllowed();
    const { findFirstCard, findFirstAttachment, dbUpdate, revalidatePath } =
      getBoardMocks();
    findFirstCard.mockResolvedValue(cardOnBoard(7));
    findFirstAttachment.mockResolvedValue({ id: 5 });
    const where = vi.fn().mockResolvedValue(undefined);
    const set = vi.fn().mockReturnValue({ where });
    dbUpdate.mockReturnValue({ set });

    await setCardCoverAction({
      boardId,
      cardId: 7,
      coverUrl: "https://utfs.io/f/flyer.png",
    });

    expect(set).toHaveBeenCalledWith({
      coverUrl: "https://utfs.io/f/flyer.png",
    });
    expect(revalidatePath).toHaveBeenCalledWith(`/boards/${boardId}`);
  });

  it("rejects setCardCoverAction when attachment is not on the card", async () => {
    mockAuthenticatedUser();
    mockBoardAccessAllowed();
    const { findFirstCard, findFirstAttachment, dbUpdate } = getBoardMocks();
    findFirstCard.mockResolvedValue(cardOnBoard(7));
    findFirstAttachment.mockResolvedValue(null);

    await expect(
      setCardCoverAction({
        boardId,
        cardId: 7,
        coverUrl: "https://utfs.io/f/other.png",
      }),
    ).rejects.toThrow("El adjunto de portada no pertenece a esta tarjeta");

    expect(dbUpdate).not.toHaveBeenCalled();
  });
});

describe("archiveCardAction & unarchiveCardAction", () => {
  it("allows a board member to archive and unarchive a normal card", async () => {
    mockAuthenticatedUser({ role: "user" });
    mockBoardAccessAllowed();
    const { findFirstCard, dbUpdate, revalidatePath } = getBoardMocks();
    findFirstCard.mockResolvedValue(cardOnBoard(7));

    await archiveCardAction({ boardId, cardId: 7 });
    expect(dbUpdate).toHaveBeenCalled();
    expect(revalidatePath).toHaveBeenCalledWith(`/boards/${boardId}`);

    dbUpdate.mockClear();
    revalidatePath.mockClear();

    await unarchiveCardAction({ boardId, cardId: 7 });
    expect(dbUpdate).toHaveBeenCalled();
    expect(revalidatePath).toHaveBeenCalledWith(`/boards/${boardId}`);
  });

  it("rejects non-delegates archiving a Recursos card", async () => {
    mockAuthenticatedUser({ role: "user" });
    mockBoardAccessAllowed();
    const { findFirstCard, dbUpdate } = getBoardMocks();
    findFirstCard.mockResolvedValue(
      cardOnBoard(7, { listTitle: "Recursos" }),
    );

    await expect(archiveCardAction({ boardId, cardId: 7 })).rejects.toThrow(
      "Solo un delegado puede archivar tarjetas de Recursos",
    );
    expect(dbUpdate).not.toHaveBeenCalled();
  });

  it("rejects archiving on an archived board", async () => {
    const { canAccessBoard, isBoardArchived, dbUpdate } = getBoardMocks();
    mockAuthenticatedUser({ role: "delegate" });
    canAccessBoard.mockResolvedValue(true);
    isBoardArchived.mockResolvedValue(true);

    await expect(archiveCardAction({ boardId, cardId: 7 })).rejects.toThrow(
      "Este tablero está archivado y no se puede editar",
    );
    expect(dbUpdate).not.toHaveBeenCalled();
  });
});

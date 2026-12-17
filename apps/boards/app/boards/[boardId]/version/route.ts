import { eq } from "drizzle-orm";

import { db } from "@workspace/db";
import { boards } from "@workspace/db/schema";

import { canAccessBoard } from "@/lib/boards";
import { requireSession } from "@/lib/session";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ boardId: string }> },
) {
  const authResult = await requireSession();
  if (!authResult.ok) {
    return Response.json({ error: "No autenticado" }, { status: 401 });
  }

  const boardId = Number((await params).boardId);
  if (!Number.isInteger(boardId) || boardId <= 0) {
    return Response.json({ error: "Tablero no encontrado" }, { status: 404 });
  }

  if (!(await canAccessBoard(authResult.session.user, boardId))) {
    return Response.json(
      { error: "No tienes acceso a este tablero" },
      { status: 403 },
    );
  }

  const board = await db.query.boards.findFirst({
    where: eq(boards.id, boardId),
    columns: { updatedAt: true },
  });

  if (!board) {
    return Response.json({ error: "Tablero no encontrado" }, { status: 404 });
  }

  return Response.json(
    { version: board.updatedAt.toISOString() },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    },
  );
}

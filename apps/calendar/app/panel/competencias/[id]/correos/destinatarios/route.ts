import { eq } from "drizzle-orm";

import { db } from "@workspace/db";
import {
  BOARDS_TOOLS_DENIED_MESSAGE,
  competitionHasBoardsToolsBeta,
} from "@workspace/db/beta-features";
import { competitions } from "@workspace/db/schema";
import { log } from "@workspace/server/log";

import { requireSession } from "@/lib/session";
import { loadEmailActorForCompetition } from "../../_lib/competition-email-approval";
import { competitorRecipientsFromWcif } from "@/lib/wca-authenticated-wcif";

import { loadAuthenticatedWcifForCompetition } from "../../_lib/competitor-email";

function recipientsToCsv(rows: { name: string; email: string }[]): string {
  const escape = (value: string) => {
    if (/[",\n\r]/.test(value)) {
      return `"${value.replaceAll('"', '""')}"`;
    }
    return value;
  };
  const lines = ["nombre,email"];
  for (const row of rows) {
    lines.push(`${escape(row.name)},${escape(row.email)}`);
  }
  return `${lines.join("\n")}\n`;
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const authResult = await requireSession();
  if (!authResult.ok) {
    return new Response(authResult.message ?? "No autenticado", {
      status: 401,
    });
  }

  const competitionId = Number((await params).id);
  if (!Number.isInteger(competitionId) || competitionId <= 0) {
    return new Response("Competencia no encontrada", { status: 404 });
  }

  const competition = await db.query.competitions.findFirst({
    where: eq(competitions.id, competitionId),
    columns: {
      id: true,
      boardId: true,
      wcaCompetitionUrl: true,
    },
  });
  if (!competition) {
    return new Response("Competencia no encontrada", { status: 404 });
  }

  if (!(await competitionHasBoardsToolsBeta(db, competition.boardId))) {
    return new Response(BOARDS_TOOLS_DENIED_MESSAGE, { status: 403 });
  }

  const actor = await loadEmailActorForCompetition({
    competitionId: competition.id,
    userId: authResult.session.user.id,
    wcaId: authResult.session.user.wcaId ?? null,
  });
  if (!actor.canAccess) {
    return new Response(
      "Solo delegados u organizadores de la competencia pueden descargar destinatarios.",
      { status: 403 },
    );
  }

  const loaded = await loadAuthenticatedWcifForCompetition({
    userId: authResult.session.user.id,
    competitionId: competition.id,
    wcaCompetitionUrl: competition.wcaCompetitionUrl,
  });
  if (!loaded.ok) {
    return new Response(loaded.message, { status: 409 });
  }

  try {
    const recipients = competitorRecipientsFromWcif(loaded.wcif.persons);
    const csv = recipientsToCsv(recipients);
    const filename = `destinatarios-${loaded.wcaId}.csv`;

    return new Response(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    log.error("calendar.recipients_csv_failed", { competitionId, error });
    return new Response("No se pudo generar la lista de destinatarios", {
      status: 500,
    });
  }
}

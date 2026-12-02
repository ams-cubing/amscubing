/**
 * Promote board_member rows on competition boards to non-primary organizers
 * when they are missing from competition_organizer.
 *
 * Usage:
 *   pnpm --filter @workspace/db db:backfill-board-member-organizers -- --dry-run
 *   pnpm --filter @workspace/db db:backfill-board-member-organizers
 */

import "./env";

import { and, eq, isNotNull, sql } from "drizzle-orm";

import { db } from "./index";
import { syncOrganizerDutiesChecklist } from "./organizer-duties-checklist";
import {
  boardMembers,
  boards,
  competitionOrganizers,
} from "./schema";

const USAGE = `Uso: pnpm --filter @workspace/db db:backfill-board-member-organizers [--dry-run]

Inserta competition_organizer (is_primary = false) por cada board_member de un
tablero ligado a una competencia que aún no sea organizador.`;

function parseArgs(argv: string[]) {
  let dryRun = false;
  for (const arg of argv) {
    if (arg === "--dry-run") dryRun = true;
    else if (arg === "--help" || arg === "-h") {
      console.log(USAGE);
      process.exit(0);
    } else {
      console.error(`Argumento desconocido: ${arg}\n\n${USAGE}`);
      process.exit(1);
    }
  }
  return { dryRun };
}

async function main() {
  const { dryRun } = parseArgs(process.argv.slice(2));

  const candidates = await db
    .select({
      competitionId: boards.competitionId,
      userId: boardMembers.userId,
    })
    .from(boardMembers)
    .innerJoin(boards, eq(boards.id, boardMembers.boardId))
    .leftJoin(
      competitionOrganizers,
      and(
        eq(competitionOrganizers.competitionId, boards.competitionId),
        eq(competitionOrganizers.organizerUserId, boardMembers.userId),
      ),
    )
    .where(
      and(
        isNotNull(boards.competitionId),
        sql`${competitionOrganizers.organizerUserId} is null`,
      ),
    );

  const unique = new Map<string, { competitionId: number; userId: string }>();
  for (const row of candidates) {
    if (row.competitionId == null) continue;
    const key = `${row.competitionId}:${row.userId}`;
    if (!unique.has(key)) {
      unique.set(key, {
        competitionId: row.competitionId,
        userId: row.userId,
      });
    }
  }

  const toInsert = [...unique.values()];
  const competitionIds = [...new Set(toInsert.map((r) => r.competitionId))];

  console.log(
    `${dryRun ? "[dry-run] " : ""}Miembros a promover: ${toInsert.length} en ${competitionIds.length} competencia(s)`,
  );
  for (const row of toInsert.slice(0, 20)) {
    console.log(`  competition=${row.competitionId} user=${row.userId}`);
  }
  if (toInsert.length > 20) {
    console.log(`  … y ${toInsert.length - 20} más`);
  }

  if (dryRun || toInsert.length === 0) {
    return;
  }

  await db.insert(competitionOrganizers).values(
    toInsert.map((row) => ({
      competitionId: row.competitionId,
      organizerUserId: row.userId,
      isPrimary: false,
    })),
  );

  for (const competitionId of competitionIds) {
    await syncOrganizerDutiesChecklist(db, competitionId);
  }

  console.log(
    `Listo: ${toInsert.length} organizador(es) insertados; checklist sincronizado en ${competitionIds.length} competencia(s).`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

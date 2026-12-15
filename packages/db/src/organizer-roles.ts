import { and, asc, desc, eq } from "drizzle-orm";

import type { db } from "./index";
import { competitionOrganizers, user } from "./schema";

type DbOrTx = Pick<typeof db, "select" | "update" | "query">;

export const MAX_ORGANIZER_ROLE_DESCRIPTION_LENGTH = 1000;

export class OrganizerRolesError extends Error {}

export type CompetitionOrganizerRole = {
  userId: string;
  name: string;
  isPrimary: boolean;
  roleDescription: string | null;
};

export type OrganizerRoleInput = {
  userId: string;
  roleDescription: string;
};

export function normalizeOrganizerRoleDescription(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.length > MAX_ORGANIZER_ROLE_DESCRIPTION_LENGTH) {
    throw new OrganizerRolesError(
      `El rol no puede pasar de ${MAX_ORGANIZER_ROLE_DESCRIPTION_LENGTH} caracteres`,
    );
  }
  return trimmed;
}

export async function listCompetitionOrganizerRoles(
  dbOrTx: DbOrTx,
  competitionId: number,
): Promise<CompetitionOrganizerRole[]> {
  const rows = await dbOrTx
    .select({
      userId: user.id,
      name: user.name,
      isPrimary: competitionOrganizers.isPrimary,
      roleDescription: competitionOrganizers.roleDescription,
    })
    .from(competitionOrganizers)
    .innerJoin(user, eq(user.id, competitionOrganizers.organizerUserId))
    .where(eq(competitionOrganizers.competitionId, competitionId))
    .orderBy(desc(competitionOrganizers.isPrimary), asc(user.name));

  return rows.map((row) => ({
    userId: row.userId,
    name: row.name,
    isPrimary: row.isPrimary,
    roleDescription: row.roleDescription,
  }));
}

/**
 * Updates role descriptions for organizers of a competition.
 * Rejects if any userId is not an organizer of that competition.
 */
export async function saveCompetitionOrganizerRoles(
  dbOrTx: DbOrTx,
  competitionId: number,
  roles: OrganizerRoleInput[],
): Promise<CompetitionOrganizerRole[]> {
  const existing = await dbOrTx
    .select({
      userId: competitionOrganizers.organizerUserId,
    })
    .from(competitionOrganizers)
    .where(eq(competitionOrganizers.competitionId, competitionId));

  const allowed = new Set(existing.map((row) => row.userId));
  for (const role of roles) {
    if (!allowed.has(role.userId)) {
      throw new OrganizerRolesError(
        "Uno o más organizadores ya no están en esta competencia",
      );
    }
  }

  for (const role of roles) {
    const roleDescription = normalizeOrganizerRoleDescription(
      role.roleDescription,
    );
    await dbOrTx
      .update(competitionOrganizers)
      .set({ roleDescription })
      .where(
        and(
          eq(competitionOrganizers.competitionId, competitionId),
          eq(competitionOrganizers.organizerUserId, role.userId),
        ),
      );
  }

  return listCompetitionOrganizerRoles(dbOrTx, competitionId);
}

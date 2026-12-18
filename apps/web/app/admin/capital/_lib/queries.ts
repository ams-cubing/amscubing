import { and, desc, eq } from "drizzle-orm";

import { db } from "@workspace/db";
import {
  competitionBudgets,
  competitionOrganizers,
  competitions,
  equipmentAcquisitions,
  user,
} from "@workspace/db/schema";
import { hasWcaId } from "@workspace/db/utils";

export type CapitalDelegateOption = {
  id: string;
  name: string;
  wcaId: string;
};

export type CapitalCompetitionOption = {
  id: number;
  name: string;
  startDate: string;
  budgetId: number | null;
  leadOrganizerName: string | null;
  leadOrganizerWcaId: string | null;
};

export type CapitalAcquisitionOption = {
  id: number;
  date: string;
  description: string;
  source: string;
};

export async function listCapitalDelegateOptions(): Promise<
  CapitalDelegateOption[]
> {
  const rows = await db
    .select({
      id: user.id,
      name: user.name,
      wcaId: user.wcaId,
    })
    .from(user)
    .where(eq(user.role, "delegate"));

  return rows
    .filter(hasWcaId)
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
}

export async function listCapitalCompetitionOptions(): Promise<
  CapitalCompetitionOption[]
> {
  const rows = await db
    .select({
      id: competitions.id,
      name: competitions.name,
      startDate: competitions.startDate,
      budgetId: competitionBudgets.id,
      leadOrganizerName: user.name,
      leadOrganizerWcaId: user.wcaId,
    })
    .from(competitions)
    .leftJoin(
      competitionBudgets,
      eq(competitionBudgets.competitionId, competitions.id),
    )
    .leftJoin(
      competitionOrganizers,
      and(
        eq(competitionOrganizers.competitionId, competitions.id),
        eq(competitionOrganizers.isPrimary, true),
      ),
    )
    .leftJoin(user, eq(user.id, competitionOrganizers.organizerUserId))
    .orderBy(desc(competitions.startDate), desc(competitions.id));

  return rows.map((r) => ({
    id: r.id,
    name: r.name ?? `Competencia #${r.id}`,
    startDate: r.startDate,
    budgetId: r.budgetId,
    leadOrganizerName: r.leadOrganizerName ?? null,
    leadOrganizerWcaId: r.leadOrganizerWcaId ?? null,
  }));
}

export async function listCapitalAcquisitionOptions(): Promise<
  CapitalAcquisitionOption[]
> {
  return db
    .select({
      id: equipmentAcquisitions.id,
      date: equipmentAcquisitions.date,
      description: equipmentAcquisitions.description,
      source: equipmentAcquisitions.source,
    })
    .from(equipmentAcquisitions)
    .orderBy(desc(equipmentAcquisitions.date), desc(equipmentAcquisitions.id));
}

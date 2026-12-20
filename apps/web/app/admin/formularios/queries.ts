import { and, asc, count, desc, eq, isNotNull, sql } from "drizzle-orm";

import { db } from "@workspace/db";
import {
  amsFormResponses,
  amsForms,
  amsFormVersions,
  competitions,
  user,
} from "@workspace/db/schema";

export async function listAdminForms() {
  const responseCounts = db
    .select({
      formId: amsFormResponses.formId,
      total: count().as("total"),
    })
    .from(amsFormResponses)
    .groupBy(amsFormResponses.formId)
    .as("response_counts");

  return db
    .select({
      id: amsForms.id,
      slug: amsForms.slug,
      title: amsForms.title,
      status: amsForms.status,
      updatedAt: amsForms.updatedAt,
      publishedVersion: amsFormVersions.version,
      responseCount: sql<number>`coalesce(${responseCounts.total}, 0)`.mapWith(
        Number,
      ),
    })
    .from(amsForms)
    .leftJoin(
      amsFormVersions,
      eq(amsFormVersions.id, amsForms.publishedVersionId),
    )
    .leftJoin(responseCounts, eq(responseCounts.formId, amsForms.id))
    .orderBy(desc(amsForms.updatedAt), asc(amsForms.title));
}

export async function getAdminForm(formId: number) {
  return db.query.amsForms.findFirst({
    where: eq(amsForms.id, formId),
    with: {
      publishedVersion: true,
      versions: {
        orderBy: (version, { desc: d }) => [d(version.version)],
        limit: 10,
      },
    },
  });
}

export async function listFormResponseCompetitions(formId: number) {
  return db
    .selectDistinct({
      id: competitions.id,
      name: competitions.name,
    })
    .from(amsFormResponses)
    .innerJoin(
      competitions,
      eq(competitions.id, amsFormResponses.competitionId),
    )
    .where(
      and(
        eq(amsFormResponses.formId, formId),
        isNotNull(amsFormResponses.competitionId),
      ),
    )
    .orderBy(asc(competitions.name));
}

export async function listFormResponses(
  formId: number,
  competitionId?: number | null,
) {
  const conditions = [eq(amsFormResponses.formId, formId)];
  if (competitionId != null) {
    conditions.push(eq(amsFormResponses.competitionId, competitionId));
  }

  return db
    .select({
      id: amsFormResponses.id,
      createdAt: amsFormResponses.createdAt,
      answers: amsFormResponses.answers,
      formVersionId: amsFormResponses.formVersionId,
      version: amsFormVersions.version,
      competitionId: amsFormResponses.competitionId,
      competitionName: competitions.name,
      respondentName: user.name,
      respondentEmail: user.email,
      respondentWcaId: user.wcaId,
    })
    .from(amsFormResponses)
    .innerJoin(
      amsFormVersions,
      eq(amsFormVersions.id, amsFormResponses.formVersionId),
    )
    .leftJoin(user, eq(user.id, amsFormResponses.respondentUserId))
    .leftJoin(
      competitions,
      eq(competitions.id, amsFormResponses.competitionId),
    )
    .where(and(...conditions))
    .orderBy(desc(amsFormResponses.createdAt));
}

export async function getFormResponse(formId: number, responseId: number) {
  const [row] = await db
    .select({
      id: amsFormResponses.id,
      createdAt: amsFormResponses.createdAt,
      answers: amsFormResponses.answers,
      formVersionId: amsFormResponses.formVersionId,
      version: amsFormVersions.version,
      fields: amsFormVersions.fields,
      competitionId: amsFormResponses.competitionId,
      competitionName: competitions.name,
      respondentName: user.name,
      respondentEmail: user.email,
      respondentWcaId: user.wcaId,
    })
    .from(amsFormResponses)
    .innerJoin(
      amsFormVersions,
      eq(amsFormVersions.id, amsFormResponses.formVersionId),
    )
    .leftJoin(user, eq(user.id, amsFormResponses.respondentUserId))
    .leftJoin(
      competitions,
      eq(competitions.id, amsFormResponses.competitionId),
    )
    .where(
      and(
        eq(amsFormResponses.formId, formId),
        eq(amsFormResponses.id, responseId),
      ),
    )
    .limit(1);

  return row ?? null;
}

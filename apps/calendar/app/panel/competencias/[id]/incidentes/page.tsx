import { Suspense } from "react";
import type { Route } from "next";
import Link from "next/link";
import { forbidden, notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { ArrowLeft } from "lucide-react";

import { db } from "@workspace/db";
import { listCompetitionIncidents } from "@workspace/db/competition-incidents";
import { MAX_INCIDENT_ROUNDS } from "@workspace/db/competition-incident-labels";
import { competitionDelegates, competitions, user } from "@workspace/db/schema";
import {
  extractWcaCompetitionIdFromUrl,
  fetchPublicWcifForIncidents,
  incidentOptionsFromWcif,
} from "@workspace/server/wca-incident-options";
import { Button } from "@workspace/ui/components/button";
import { Skeleton } from "@workspace/ui/components/skeleton";

import { requireDelegate } from "@/lib/session";

import { CalendarIncidentsClient } from "./_components/calendar-incidents-client";

type Params = Promise<{ id: string }>;

async function PageContent({ params }: { params: Params }) {
  const auth = await requireDelegate();
  if (!auth.ok) {
    forbidden();
  }

  const { id } = await params;
  const competitionId = Number(id);
  if (!Number.isInteger(competitionId) || competitionId <= 0) {
    notFound();
  }

  const competition = await db.query.competitions.findFirst({
    where: eq(competitions.id, competitionId),
    columns: {
      id: true,
      name: true,
      incidentsSheetUrl: true,
      wcaCompetitionUrl: true,
    },
  });

  if (!competition) {
    notFound();
  }

  const wcaId = extractWcaCompetitionIdFromUrl(competition.wcaCompetitionUrl);

  const [incidents, delegates, wcif] = await Promise.all([
    listCompetitionIncidents(db, competition.id),
    db
      .select({ userId: user.id, name: user.name })
      .from(competitionDelegates)
      .innerJoin(user, eq(user.wcaId, competitionDelegates.delegateWcaId))
      .where(
        and(
          eq(competitionDelegates.competitionId, competition.id),
          eq(competitionDelegates.status, "accepted"),
        ),
      )
      .orderBy(asc(user.name)),
    wcaId ? fetchPublicWcifForIncidents(wcaId) : Promise.resolve(null),
  ]);

  const options = incidentOptionsFromWcif(wcif, MAX_INCIDENT_ROUNDS);

  return (
    <div>
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <Button asChild variant="ghost" size="sm" className="-ml-2">
              <Link
                prefetch={false}
                href={`/panel/competencias/${competition.id}` as Route}
              >
                <ArrowLeft className="size-4" />
                Volver a la competencia
              </Link>
            </Button>
            <h1 className="text-2xl font-bold">
              Incidentes — {competition.name || "Competencia sin nombre"}
            </h1>
          </div>
        </div>

        <CalendarIncidentsClient
          competitionId={competition.id}
          initialIncidents={incidents}
          initialSheetUrl={competition.incidentsSheetUrl}
          competitors={options.competitors}
          events={options.events}
          delegates={delegates}
          wcifLoaded={wcif != null}
        />
      </div>
    </div>
  );
}

function IncidentsPageSkeleton() {
  return (
    <div aria-busy="true">
      <span className="sr-only">Cargando incidentes…</span>
      <div className="mx-auto max-w-6xl space-y-6" aria-hidden>
        <div className="space-y-2">
          <Skeleton className="h-8 w-44" />
          <Skeleton className="h-8 w-80 max-w-full" />
        </div>
        <Skeleton className="h-72 w-full rounded-lg" />
      </div>
    </div>
  );
}

export default function Page({ params }: { params: Params }) {
  return (
    <Suspense fallback={<IncidentsPageSkeleton />}>
      <PageContent params={params} />
    </Suspense>
  );
}

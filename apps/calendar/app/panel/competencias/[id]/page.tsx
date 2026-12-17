import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getBoardTemplateState } from "@workspace/db/clone-board";
import { SearchParamToast } from "@workspace/ui/components/search-param-toast";

import { getReassignmentOptions } from "@/lib/reassignment-candidates";
import { formatAction } from "@/lib/utils";
import { requireDelegate } from "@/lib/session";

import { CompetitionDetailView } from "./_components/competition-detail-view";
import { CompetitionBudgetSection } from "./_components/competition-budget-section";
import { CompetitionCustomEmailSection } from "./_components/competition-custom-email-section";
import { CompetitionEquipmentSection } from "./_components/competition-equipment-section";
import { CompetitionIncidentsSection } from "./_components/competition-incidents-section";
import { DetailsDialog } from "./_components/details-dialog";
import {
  getCompetitionLogs,
  getCompetitionWithRelations,
  getMultiCompetitionOrganizerIds,
} from "./_lib/queries";
import Loading from "./loading";

type Params = Promise<{ id: string }>;

async function PageContent({
  params,
}: {
  params: Params;
}): Promise<React.JSX.Element> {
  const { id } = await params;
  const competition = await getCompetitionWithRelations(Number(id));

  if (!competition) {
    notFound();
  }

  const [
    competitionLogs,
    authResult,
    multiCompetitionOrganizerIds,
    boardState,
  ] = await Promise.all([
    getCompetitionLogs(competition.id),
    requireDelegate(),
    getMultiCompetitionOrganizerIds(
      competition.organizers.map((row) => row.organizerUserId),
    ),
    competition.boardId
      ? getBoardTemplateState(competition.boardId)
      : Promise.resolve(null),
  ]);

  const currentUserWcaId = authResult.ok ? authResult.session.user.wcaId : null;
  const pendingForCurrentUser = competition.delegates.some(
    (row) =>
      row.status === "pending" &&
      row.delegateWcaId === currentUserWcaId &&
      Boolean(currentUserWcaId),
  );

  const reassignmentCandidates = pendingForCurrentUser
    ? await getReassignmentOptions({
        stateId: competition.stateId,
        startDate: competition.startDate,
        endDate: competition.endDate,
        excludeWcaIds: [
          ...(currentUserWcaId ? [currentUserWcaId] : []),
          ...competition.delegates
            .filter((row) => row.status === "declined")
            .map((row) => row.delegateWcaId),
        ],
      })
    : [];

  return (
    <main className="p-4 md:p-6 lg:p-8">
      <div className="max-w-4xl mx-auto space-y-6 md:space-y-8">
        <CompetitionDetailView
          competition={competition}
          currentUserWcaId={currentUserWcaId}
          reassignmentCandidates={reassignmentCandidates}
          multiCompetitionOrganizerIds={multiCompetitionOrganizerIds}
          boardState={boardState}
        />

        <CompetitionEquipmentSection competitionId={competition.id} />
        <CompetitionBudgetSection competitionId={competition.id} />
        <CompetitionIncidentsSection competitionId={competition.id} />
        <CompetitionCustomEmailSection competitionId={competition.id} />

        <div className="bg-card border rounded-lg p-4 md:p-6 shadow-sm">
          <h2 className="text-lg md:text-xl font-bold mb-4">
            Registro de Actividades
          </h2>
          {competitionLogs.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Aún no hay actividad registrada.
            </p>
          ) : (
            <ul className="space-y-3">
              {competitionLogs.map((log) => (
                <li
                  key={log.id}
                  className="bg-muted/50 border rounded-lg p-3 md:p-4"
                >
                  <p className="text-xs text-muted-foreground mb-1">
                    {new Date(log.createdAt).toLocaleString()}
                  </p>
                  <p className="text-sm">
                    <span className="font-medium">
                      {log.actor
                        ? `${log.actor.name} (${log.actor.wcaId})`
                        : "Usuario eliminado"}
                    </span>{" "}
                    realizó la siguiente acción:{" "}
                    <strong className="text-primary">
                      {formatAction(log.action)}
                    </strong>
                  </p>
                  <DetailsDialog details={log.details} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </main>
  );
}

export default function Page({ params }: { params: Params }) {
  return (
    <>
      <Suspense fallback={null}>
        <SearchParamToast
          param="guardado"
          messages={{ equipo: "Equipo confirmado" }}
        />
      </Suspense>
      <Suspense fallback={<Loading />}>
        <PageContent params={params} />
      </Suspense>
    </>
  );
}

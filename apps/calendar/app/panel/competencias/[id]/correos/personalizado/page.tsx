import type { Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { db } from "@workspace/db";
import {
  BOARDS_TOOLS_DENIED_MESSAGE,
  competitionHasBoardsToolsBeta,
} from "@workspace/db/beta-features";
import { loadCompetitionEmailActor } from "@workspace/db/competition-email-send-requests";
import { Button } from "@workspace/ui/components/button";

import { requireDelegate } from "@/lib/session";

import { CustomEmailForm } from "../../_components/custom-email-form";
import { getCompetitionWithRelations } from "../../_lib/queries";

type Params = Promise<{ id: string }>;

export default async function CompetitionCustomEmailPage({
  params,
}: {
  params: Params;
}) {
  const auth = await requireDelegate();
  if (!auth.ok) {
    notFound();
  }

  const { id } = await params;
  const competitionId = Number(id);
  if (!Number.isInteger(competitionId) || competitionId <= 0) {
    notFound();
  }

  const actor = await loadCompetitionEmailActor(db, {
    competitionId,
    userId: auth.session.user.id,
    wcaId: auth.session.user.wcaId ?? null,
  });
  if (!actor.canAccess) notFound();

  const competition = await getCompetitionWithRelations(competitionId);
  if (!competition) notFound();

  if (!(await competitionHasBoardsToolsBeta(db, competition.boardId))) {
    return (
      <div>
        <div className="mx-auto max-w-2xl space-y-3">
          <h1 className="text-xl font-bold">Correo personalizado (beta)</h1>
          <p className="text-muted-foreground text-sm">
            {BOARDS_TOOLS_DENIED_MESSAGE}
          </p>
          <Button asChild variant="outline" size="sm">
            <Link prefetch={false} href={"/panel" as Route}>
              Volver al panel
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="mx-auto max-w-3xl space-y-6 md:space-y-8">
        <div className="space-y-3">
          <Button asChild variant="ghost" size="sm" className="-ml-2">
            <Link
              prefetch={false}
              href={`/panel/competencias/${competitionId}` as Route}
            >
              <ArrowLeft className="size-4" />
              Volver a la competencia
            </Link>
          </Button>
          <div>
            <h1 className="text-xl font-bold md:text-2xl">
              Correo personalizado —{" "}
              {competition.name?.trim() || competition.city}
            </h1>
            <p className="text-muted-foreground mt-1 text-sm">
              Envía un aviso a competidores aceptados cuando no baste el
              informativo ni el de agradecimiento.
            </p>
          </div>
        </div>

        <CustomEmailForm competitionId={competitionId} />
      </div>
    </div>
  );
}

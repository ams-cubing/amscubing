import { Suspense } from "react";
import type { Route } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound, unauthorized } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { db } from "@workspace/db";
import {
  BOARDS_TOOLS_DENIED_MESSAGE,
  competitionHasBoardsToolsBeta,
} from "@workspace/db/beta-features";
import { loadCompetitionEmailActor } from "@workspace/db/competition-email-send-requests";
import { Button } from "@workspace/ui/components/button";

import { auth } from "@/lib/auth";

import { CustomEmailForm } from "../../../../../panel/competencias/[id]/_components/custom-email-form";
import { getCompetitionWithRelations } from "../../../../../panel/competencias/[id]/_lib/queries";
import Loading from "../../../loading";

type Params = Promise<{ id: string }>;

async function OrganizerCustomEmailContent({ params }: { params: Params }) {
  const session = await auth.api.getSession({
    headers: await headers(),
  });
  if (!session?.user) unauthorized();

  const { id } = await params;
  const competitionId = Number(id);
  if (!Number.isInteger(competitionId) || competitionId <= 0) {
    notFound();
  }

  const actor = await loadCompetitionEmailActor(db, {
    competitionId,
    userId: session.user.id,
    wcaId: session.user.wcaId ?? null,
  });
  if (!actor.canAccess) notFound();

  const competition = await getCompetitionWithRelations(competitionId);
  if (!competition) notFound();

  if (!(await competitionHasBoardsToolsBeta(db, competition.boardId))) {
    return (
      <div className="mx-auto max-w-2xl space-y-3 p-6">
        <h1 className="text-xl font-bold">Correo personalizado (beta)</h1>
        <p className="text-muted-foreground text-sm">
          {BOARDS_TOOLS_DENIED_MESSAGE}
        </p>
        <Button asChild variant="outline" size="sm">
          <Link prefetch={false} href={"/mis-competencias/correos" as Route}>
            Volver a correos
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4 md:space-y-8 md:p-6">
      <div className="space-y-3">
        <Button asChild variant="ghost" size="sm" className="-ml-2">
          <Link
            prefetch={false}
            href={"/mis-competencias/correos" as Route}
          >
            <ArrowLeft className="size-4" />
            Volver a correos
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

      <CustomEmailForm
        competitionId={competitionId}
        recipientsHref={`/mis-competencias/${competitionId}/correos/destinatarios`}
      />
    </div>
  );
}

export default function OrganizerCustomEmailPage({
  params,
}: {
  params: Params;
}) {
  return (
    <Suspense fallback={<Loading />}>
      <OrganizerCustomEmailContent params={params} />
    </Suspense>
  );
}

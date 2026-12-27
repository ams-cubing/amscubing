import { Suspense } from "react";
import { headers } from "next/headers";
import Link from "next/link";
import { unauthorized } from "next/navigation";
import type { Route } from "next";

import { db } from "@workspace/db";
import {
  competitionEmailKindLabel,
  listPendingCompetitionEmailSendRequestsForUser,
} from "@workspace/db/competition-email-send-requests";
import { competitions } from "@workspace/db/schema";
import { inArray } from "drizzle-orm";

import { auth } from "@/lib/auth";
import { getBoardsUrl } from "@/lib/urls";

import { PublicPageShell } from "../../_components/public-page-shell";
import { getUserOrganizerCompetitionIds } from "../_lib/queries";
import Loading from "../loading";

async function CorreosContent() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });
  if (!session?.user) unauthorized();

  const organizerIds = await getUserOrganizerCompetitionIds(session.user.id);
  const [pending, organized] = await Promise.all([
    listPendingCompetitionEmailSendRequestsForUser(db, {
      userId: session.user.id,
    }),
    organizerIds.length > 0
      ? db
          .select({
            id: competitions.id,
            name: competitions.name,
            city: competitions.city,
            boardId: competitions.boardId,
          })
          .from(competitions)
          .where(inArray(competitions.id, organizerIds))
      : Promise.resolve([]),
  ]);

  return (
    <PublicPageShell
      title="Correos"
      description="Solicitudes pendientes y correo personalizado de las competencias que organizas."
      width="medium"
    >
      <section className="space-y-3">
        <h2 className="ams-display text-2xl leading-none">
          Solicitudes pendientes
        </h2>
        {pending.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No hay solicitudes de envío pendientes.
          </p>
        ) : (
          pending.map((request) => (
            <article
              key={request.id}
              className="space-y-2 rounded-3xl border border-black/10 p-5 md:p-6"
            >
              <p className="text-xs font-bold uppercase tracking-widest text-black/50">
                {competitionEmailKindLabel(request.kind)}
              </p>
              <h3 className="ams-heading text-base font-bold text-ams-navy md:text-lg">
                {request.competitionName?.trim() || request.competitionCity}
              </h3>
              <p className="text-sm text-muted-foreground">
                {request.subject}
                {request.requestedByName
                  ? ` · ${request.requestedByName}`
                  : ""}
              </p>
              {request.kind === "custom" ? (
                <Link
                  prefetch={false}
                  href={
                    `/mis-competencias/${request.competitionId}/correos/personalizado` as Route
                  }
                  className="text-sm font-semibold text-primary hover:underline"
                >
                  Ver correo personalizado
                </Link>
              ) : request.competitionId &&
                organized.find((row) => row.id === request.competitionId)
                  ?.boardId ? (
                <a
                  href={`${getBoardsUrl()}/boards/${
                    organized.find((row) => row.id === request.competitionId)
                      ?.boardId
                  }`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm font-semibold text-primary hover:underline"
                >
                  Abrir tablero
                </a>
              ) : null}
            </article>
          ))
        )}
      </section>

      <section className="space-y-3">
        <h2 className="ams-display text-2xl leading-none">
          Correo personalizado
        </h2>
        {organized.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Cuando organices una competencia, podrás redactar avisos
            personalizados desde aquí.
          </p>
        ) : (
          organized.map((competition) => (
            <article
              key={competition.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-black/10 p-5 md:p-6"
            >
              <div>
                <h3 className="ams-heading text-base font-bold text-ams-navy md:text-lg">
                  {competition.name?.trim() || competition.city}
                </h3>
                {competition.boardId ? (
                  <a
                    href={`${getBoardsUrl()}/boards/${competition.boardId}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-primary hover:underline"
                  >
                    Ver tablero AMS
                  </a>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Tablero aún no asignado
                  </p>
                )}
              </div>
              <Link
                prefetch={false}
                href={
                  `/mis-competencias/${competition.id}/correos/personalizado` as Route
                }
                className="inline-flex rounded-md bg-ams-red px-4 py-2 text-sm font-bold text-white"
              >
                Abrir correo personalizado
              </Link>
            </article>
          ))
        )}
      </section>
    </PublicPageShell>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <CorreosContent />
    </Suspense>
  );
}

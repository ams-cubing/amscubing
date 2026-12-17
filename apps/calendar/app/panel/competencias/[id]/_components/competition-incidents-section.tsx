import type { Route } from "next";
import Link from "next/link";
import { ClipboardList, ExternalLink } from "lucide-react";

import { eq } from "drizzle-orm";

import { db } from "@workspace/db";
import { listCompetitionIncidents } from "@workspace/db/competition-incidents";
import { competitions } from "@workspace/db/schema";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";

import { requireDelegate } from "@/lib/session";

export async function CompetitionIncidentsSection({
  competitionId,
}: {
  competitionId: number;
}) {
  const auth = await requireDelegate();
  if (!auth.ok) {
    return null;
  }

  const [competition, incidents] = await Promise.all([
    db.query.competitions.findFirst({
      where: eq(competitions.id, competitionId),
      columns: { incidentsSheetUrl: true },
    }),
    listCompetitionIncidents(db, competitionId),
  ]);

  if (!competition) {
    return null;
  }

  const count = incidents.length;

  return (
    <section className="bg-card space-y-4 rounded-lg border p-4 shadow-sm md:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-semibold">
            <ClipboardList className="size-4" />
            Incidencias de papeletas
          </h2>
          <p className="text-muted-foreground mt-1 text-xs">
            Registro de incidencias durante la captura de resultados. Se
            comparte con la tarjeta del tablero.
          </p>
        </div>
        <Badge variant="outline">
          {count === 0
            ? "Sin incidencias"
            : count === 1
              ? "1 incidencia"
              : `${count} incidencias`}
        </Badge>
      </div>

      {competition.incidentsSheetUrl ? (
        <div>
          <a
            href={competition.incidentsSheetUrl}
            target="_blank"
            rel="noreferrer"
            className="text-muted-foreground inline-flex items-center gap-1 text-xs hover:underline"
          >
            Excel de respaldo de incidencias
            <ExternalLink className="size-3" />
          </a>
        </div>
      ) : null}

      <Button asChild size="sm">
        <Link
          prefetch={false}
          href={`/panel/competencias/${competitionId}/incidencias` as Route}
        >
          {count > 0 ? "Ver y registrar incidencias" : "Registrar incidencias"}
        </Link>
      </Button>
    </section>
  );
}

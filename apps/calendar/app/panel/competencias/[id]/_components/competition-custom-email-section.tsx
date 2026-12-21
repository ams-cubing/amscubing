import type { Route } from "next";
import Link from "next/link";
import { Mail } from "lucide-react";
import { eq } from "drizzle-orm";

import { db } from "@workspace/db";
import { competitionHasBoardsToolsBeta } from "@workspace/db/beta-features";
import { competitions } from "@workspace/db/schema";
import { Status, StatusLabel } from "@workspace/ui/components/status";
import { Button } from "@workspace/ui/components/button";

import { requireDelegate } from "@/lib/session";

export async function CompetitionCustomEmailSection({
  competitionId,
}: {
  competitionId: number;
}) {
  const auth = await requireDelegate();
  if (!auth.ok) {
    return null;
  }

  const competition = await db.query.competitions.findFirst({
    where: eq(competitions.id, competitionId),
    columns: {
      boardId: true,
      customEmailSentAt: true,
      customEmailRecipientCount: true,
    },
  });
  if (
    !(await competitionHasBoardsToolsBeta(db, competition?.boardId ?? null))
  ) {
    return null;
  }

  const sentAt = competition?.customEmailSentAt ?? null;

  return (
    <section className="bg-card space-y-4 rounded-lg border p-4 shadow-sm md:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-semibold">
            <Mail className="size-4" />
            Correo personalizado
          </h2>
          <p className="text-muted-foreground mt-1 text-xs">
            Aviso ad hoc a competidores aceptados. Los correos informativo y
            final siguen en el tablero.
          </p>
        </div>
        {sentAt ? (
          <Status variant="success">
            <StatusLabel>
              Enviado
              {competition?.customEmailRecipientCount != null
                ? ` (${competition.customEmailRecipientCount})`
                : ""}
            </StatusLabel>
          </Status>
        ) : (
          <Status>
            <StatusLabel>Sin envío</StatusLabel>
          </Status>
        )}
      </div>

      {sentAt ? (
        <p className="text-muted-foreground text-sm">
          Último envío:{" "}
          {sentAt.toLocaleString("es-MX", {
            dateStyle: "medium",
            timeStyle: "short",
            timeZone: "America/Mexico_City",
          })}
        </p>
      ) : (
        <p className="text-muted-foreground text-sm">
          Aún no se ha enviado un correo personalizado para esta competencia.
        </p>
      )}

      <Button asChild size="sm">
        <Link
          prefetch={false}
          href={
            `/panel/competencias/${competitionId}/correos/personalizado` as Route
          }
        >
          Abrir correo personalizado
        </Link>
      </Button>
    </section>
  );
}

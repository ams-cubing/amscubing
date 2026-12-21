import type { Route } from "next";
import Link from "next/link";
import { ExternalLink, PiggyBank } from "lucide-react";

import { eq } from "drizzle-orm";

import { db } from "@workspace/db";
import { competitionHasBoardsToolsBeta } from "@workspace/db/beta-features";
import { getCompetitionBudgetSheet } from "@workspace/db/budget";
import {
  BUDGET_STATUS_LABELS,
  BUDGET_STATUS_TONES,
  formatMxnCents,
} from "@workspace/db/budget-labels";
import { competitions } from "@workspace/db/schema";
import { Status, StatusLabel } from "@workspace/ui/components/status";
import { Button } from "@workspace/ui/components/button";

import { requireDelegate } from "@/lib/session";

export async function CompetitionBudgetSection({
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
    columns: { boardId: true },
  });
  if (
    !(await competitionHasBoardsToolsBeta(db, competition?.boardId ?? null))
  ) {
    return null;
  }

  const sheet = await getCompetitionBudgetSheet(db, competitionId);

  return (
    <section className="bg-card space-y-4 rounded-lg border p-4 shadow-sm md:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-semibold">
            <PiggyBank className="size-4" />
            Costos
          </h2>
          <p className="text-muted-foreground mt-1 text-xs">
            Presupuesto en el tablero; comprobantes en Drive. El Excel queda
            como respaldo.
          </p>
        </div>
        {sheet ? (
          <Status variant={BUDGET_STATUS_TONES[sheet.budget.status]}>
            <StatusLabel>
              {BUDGET_STATUS_LABELS[sheet.budget.status]}
            </StatusLabel>
          </Status>
        ) : (
          <Status>
            <StatusLabel>Sin presupuesto</StatusLabel>
          </Status>
        )}
      </div>

      {sheet ? (
        <div className="space-y-1 text-sm">
          <p>
            Neto esperado{" "}
            <span className="font-medium">
              {formatMxnCents(sheet.summary.expectedNetCents)}
            </span>
            {" · "}
            Neto real{" "}
            <span className="font-medium">
              {formatMxnCents(sheet.summary.actualNetCents)}
            </span>
          </p>
          {sheet.budget.receiptsDriveUrl ? (
            <a
              href={sheet.budget.receiptsDriveUrl}
              target="_blank"
              rel="noreferrer"
              className="text-muted-foreground inline-flex items-center gap-1 text-xs hover:underline"
            >
              Carpeta de comprobantes
              <ExternalLink className="size-3" />
            </a>
          ) : (
            <p className="text-muted-foreground text-xs">
              Falta pegar la carpeta de Drive de comprobantes.
            </p>
          )}
        </div>
      ) : (
        <p className="text-muted-foreground text-sm">
          Los organizadores aún no han abierto el presupuesto en el tablero.
        </p>
      )}

      <Button asChild size="sm">
        <Link
          prefetch={false}
          href={`/panel/competencias/${competitionId}/costos` as Route}
        >
          Revisar costos
        </Link>
      </Button>
    </section>
  );
}

import { Suspense } from "react";
import { headers } from "next/headers";
import { unauthorized } from "next/navigation";

import { db } from "@workspace/db";
import { formatMxnCents } from "@workspace/db/budget-labels";
import { listResponsibleRemanentes } from "@workspace/db/capital";

import { auth } from "@/lib/auth";

import { PublicPageShell } from "../../_components/public-page-shell";
import Loading from "../loading";

const SPEND_STATUS_LABELS: Record<string, string> = {
  proposed: "Pendiente de aprobación",
  approved: "Aprobado",
  rejected: "Rechazado",
  none: "Sin aprobación",
};

function formatDate(iso: string | null) {
  if (!iso) return "Sin fecha";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

async function RemanentesContent() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });
  if (!session?.user) unauthorized();

  const remanentes = await listResponsibleRemanentes(db, {
    userId: session.user.id,
    wcaId: session.user.wcaId ?? null,
  });

  return (
    <PublicPageShell
      title="Mis remanentes"
      description="Saldos de competencias anteriores de las que eres organizador principal."
      width="medium"
    >
      {remanentes.length === 0 ? (
        <div className="ams-copy rounded-3xl bg-ams-soft p-6 md:p-8">
          <p className="text-black/65">
            No tienes remanentes a tu cargo. Aparecen aquí cuando eres
            organizador principal de una competencia liquidada.
          </p>
        </div>
      ) : (
        <>
          <p className="ams-copy max-w-3xl text-sm text-black/70">
            Para usar un remanente en otra competencia, el organizador de esa
            competencia lo solicita desde el presupuesto de su tablero; tú
            apruebas el uso desde la misma tarjeta.
          </p>
          <div className="grid gap-6 lg:grid-cols-2">
            {remanentes.map((r, index) => (
              <article
                key={`${index}-${r.sourceCompetitionName}`}
                className="rounded-3xl border border-black/10 p-6 md:p-8"
              >
                <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-widest text-black/50">
                      {formatDate(r.sourceCompetitionDate)}
                    </p>
                    <h2 className="ams-display text-2xl">
                      {r.sourceCompetitionName}
                    </h2>
                  </div>
                  {r.expired ? (
                    <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-bold text-red-800">
                      Vencido
                    </span>
                  ) : r.availableCents > 0 ? (
                    <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                      Disponible
                    </span>
                  ) : (
                    <span className="rounded-full bg-black/5 px-3 py-1 text-xs font-bold text-black/60">
                      Comprometido
                    </span>
                  )}
                </div>

                <dl className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <dt className="text-black/50">Remanente original</dt>
                    <dd className="font-bold">
                      {formatMxnCents(r.netRemanenteCents)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-black/50">Disponible hoy</dt>
                    <dd className="font-bold">
                      {formatMxnCents(r.availableCents)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-black/50">Vence</dt>
                    <dd className="font-bold">{formatDate(r.expiresOn)}</dd>
                  </div>
                  <div>
                    <dt className="text-black/50">Resguardo AMS</dt>
                    <dd className="font-bold">{r.holderName ?? "Sin asignar"}</dd>
                  </div>
                </dl>

                {r.usages.length > 0 && (
                  <div className="mt-6 border-t border-black/10 pt-4">
                    <p className="mb-2 text-xs font-bold uppercase tracking-widest text-black/50">
                      Usos solicitados o aplicados
                    </p>
                    <ul className="space-y-2 text-sm">
                      {r.usages.map((u, usageIndex) => (
                        <li
                          key={`${u.budgetCompetitionName}-${usageIndex}`}
                          className="flex flex-wrap items-center justify-between gap-2"
                        >
                          <span>{u.budgetCompetitionName}</span>
                          <span className="flex items-center gap-2">
                            <span className="font-bold">
                              {formatMxnCents(u.amountCents)}
                            </span>
                            <span className="rounded-full bg-ams-soft px-2 py-0.5 text-xs font-bold">
                              {SPEND_STATUS_LABELS[u.spendStatus] ??
                                u.spendStatus}
                            </span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </article>
            ))}
          </div>
        </>
      )}
    </PublicPageShell>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <RemanentesContent />
    </Suspense>
  );
}

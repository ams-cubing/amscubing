import { db } from "@workspace/db";
import { formatMxnCents } from "@workspace/db/budget-labels";
import { listResponsibleRemanentes } from "@workspace/db/capital";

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

export async function OrganizerRemanentes({
  userId,
  wcaId,
}: {
  userId: string;
  wcaId: string | null;
}) {
  const remanentes = await listResponsibleRemanentes(db, { userId, wcaId });
  if (remanentes.length === 0) return null;

  return (
    <section className="mb-14" aria-labelledby="mis-remanentes">
      <p className="ams-heading mb-2 text-sm font-bold uppercase tracking-[0.12em] text-ams-red">
        Competencias
      </p>
      <h2
        id="mis-remanentes"
        className="ams-display mb-6 text-[clamp(2rem,5vw,3.25rem)] leading-none"
      >
        Mis remanentes
      </h2>
      <p className="ams-copy mb-6 max-w-3xl text-sm text-black/70">
        Saldos de competencias anteriores de las que eres organizador
        principal. Para usar un remanente en otra competencia, el organizador
        de esa competencia lo solicita desde el presupuesto de su tablero; tú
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
                <h3 className="ams-display text-2xl">
                  {r.sourceCompetitionName}
                </h3>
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
                  {r.usages.map((u, index) => (
                    <li
                      key={`${u.budgetCompetitionName}-${index}`}
                      className="flex flex-wrap items-center justify-between gap-2"
                    >
                      <span>{u.budgetCompetitionName}</span>
                      <span className="flex items-center gap-2">
                        <span className="font-bold">
                          {formatMxnCents(u.amountCents)}
                        </span>
                        <span className="rounded-full bg-ams-soft px-2 py-0.5 text-xs font-bold">
                          {SPEND_STATUS_LABELS[u.spendStatus] ?? u.spendStatus}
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
    </section>
  );
}

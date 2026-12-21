import { Suspense } from "react";

import { db } from "@workspace/db";
import { getCapitalSummary } from "@workspace/db/capital";
import { formatMxnFromCents } from "@workspace/db/capital-labels";
import { Landmark, PiggyBank, Wallet } from "lucide-react";
import { Skeleton } from "@workspace/ui/components/skeleton";
import {
  Stat,
  StatDescription,
  StatIndicator,
  StatLabel,
  StatValue,
} from "@workspace/ui/components/stat";
import { cn } from "@workspace/ui/lib/utils";

async function CapitalSummaryContent() {
  const summary = await getCapitalSummary(db);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat>
          <StatLabel>Total Capital AMS</StatLabel>
          <StatIndicator variant="icon" color="success">
            <Landmark />
          </StatIndicator>
          <StatValue
            className={cn(
              "text-2xl tabular-nums",
              summary.totals.capitalCents < 0 && "text-destructive",
            )}
          >
            {formatMxnFromCents(summary.totals.capitalCents)}
          </StatValue>
          <StatDescription>
            Ingresos {formatMxnFromCents(summary.totals.reserveInCents)} − Egresos{" "}
            {formatMxnFromCents(summary.totals.expensesOutCents)}
          </StatDescription>
        </Stat>

        <Stat>
          <StatLabel>Total Remanentes</StatLabel>
          <StatIndicator variant="icon" color="info">
            <PiggyBank />
          </StatIndicator>
          <StatValue className="text-2xl tabular-nums">
            {formatMxnFromCents(summary.totals.remanentesCents)}
          </StatValue>
          <StatDescription>Saldos de organizadores en resguardo</StatDescription>
        </Stat>

        <Stat>
          <StatLabel>Total Dinero en Resguardo</StatLabel>
          <StatIndicator variant="icon" color="warning">
            <Wallet />
          </StatIndicator>
          <StatValue className="text-2xl tabular-nums">
            {formatMxnFromCents(summary.totals.totalCents)}
          </StatValue>
          <StatDescription>Capital AMS + Remanentes</StatDescription>
        </Stat>
      </div>

      <div className="overflow-x-auto rounded-xl border border-black/10 bg-white shadow-xs">
        <table className="w-full min-w-[44rem] text-left text-sm">
          <thead className="border-b border-black/10 bg-black/[0.03] text-xs uppercase tracking-wide text-black/60">
            <tr>
              <th className="px-4 py-3 font-semibold">Delegado</th>
              <th className="px-4 py-3 text-right font-semibold">
                Ingresos AMS
              </th>
              <th className="px-4 py-3 text-right font-semibold">
                Egresos AMS
              </th>
              <th className="px-4 py-3 text-right font-semibold">
                Capital AMS
              </th>
              <th className="px-4 py-3 text-right font-semibold">Remanentes</th>
              <th className="px-4 py-3 text-right font-semibold">
                Total Dinero
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-black/10">
            {summary.holders.map((h) => (
              <tr key={h.holderUserId ?? "__unassigned__"}>
                <td className="px-4 py-3 font-medium text-ams-navy">
                  {h.holderName}
                  {h.holderWcaId ? (
                    <span className="ml-2 font-mono text-xs text-black/50">
                      {h.holderWcaId}
                    </span>
                  ) : null}
                </td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {formatMxnFromCents(h.reserveInCents)}
                </td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {formatMxnFromCents(h.expensesOutCents)}
                </td>
                <td
                  className={`px-4 py-3 text-right font-semibold tabular-nums ${
                    h.capitalCents < 0 ? "text-red-700" : ""
                  }`}
                >
                  {formatMxnFromCents(h.capitalCents)}
                </td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {formatMxnFromCents(h.remanentesCents)}
                </td>
                <td className="px-4 py-3 text-right font-semibold tabular-nums">
                  {formatMxnFromCents(h.totalCents)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t-2 border-black/15 bg-black/[0.03] font-semibold">
            <tr>
              <td className="px-4 py-3">Total</td>
              <td className="px-4 py-3 text-right tabular-nums">
                {formatMxnFromCents(summary.totals.reserveInCents)}
              </td>
              <td className="px-4 py-3 text-right tabular-nums">
                {formatMxnFromCents(summary.totals.expensesOutCents)}
              </td>
              <td className="px-4 py-3 text-right tabular-nums">
                {formatMxnFromCents(summary.totals.capitalCents)}
              </td>
              <td className="px-4 py-3 text-right tabular-nums">
                {formatMxnFromCents(summary.totals.remanentesCents)}
              </td>
              <td className="px-4 py-3 text-right tabular-nums">
                {formatMxnFromCents(summary.totals.totalCents)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}

function CapitalSummarySkeleton() {
  return (
    <div className="space-y-6" aria-busy="true">
      <span className="sr-only">Cargando resumen de Capital AMS…</span>
      <div className="grid gap-4 sm:grid-cols-3" aria-hidden>
        {[1, 2, 3].map((i) => (
          <div key={i} className="rounded-2xl border bg-card p-5 shadow-xs">
            <Skeleton className="h-3.5 w-32" />
            <Skeleton className="mt-2 h-8 w-36" />
            <Skeleton className="mt-2 h-3.5 w-48" />
          </div>
        ))}
      </div>
      <div
        className="rounded-xl border border-black/10 bg-white p-4 shadow-xs"
        aria-hidden
      >
        <div className="space-y-3">
          <Skeleton className="h-9 w-full" />
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </div>
      </div>
    </div>
  );
}

export default function CapitalSummaryPage() {
  return (
    <Suspense fallback={<CapitalSummarySkeleton />}>
      <CapitalSummaryContent />
    </Suspense>
  );
}

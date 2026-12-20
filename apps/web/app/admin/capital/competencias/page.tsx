import { Suspense } from "react";

import { getCalendarUrl } from "@workspace/auth/urls";
import { db } from "@workspace/db";
import { listSettlements } from "@workspace/db/capital";
import { Skeleton } from "@workspace/ui/components/skeleton";

import {
  listCapitalCompetitionOptions,
  listCapitalDelegateOptions,
} from "../_lib/queries";
import { SettlementsClient } from "./_components/settlements-client";

async function SettlementsContent() {
  const [settlements, delegates, competitions] = await Promise.all([
    listSettlements(db),
    listCapitalDelegateOptions(),
    listCapitalCompetitionOptions(),
  ]);

  return (
    <SettlementsClient
      settlements={settlements}
      delegates={delegates}
      competitions={competitions}
      calendarUrl={getCalendarUrl()}
    />
  );
}

function CapitalSettlementsSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true">
      <span className="sr-only">Cargando competencias y remanentes…</span>
      <div className="flex flex-wrap items-center justify-between gap-3" aria-hidden>
        <div className="flex flex-wrap gap-2">
          <Skeleton className="h-9 w-48" />
          <Skeleton className="h-9 w-36" />
        </div>
        <Skeleton className="h-9 w-40" />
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

export default function CapitalSettlementsPage() {
  return (
    <Suspense fallback={<CapitalSettlementsSkeleton />}>
      <SettlementsContent />
    </Suspense>
  );
}

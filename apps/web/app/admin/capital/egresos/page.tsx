import { Suspense } from "react";

import { db } from "@workspace/db";
import { listExpenses } from "@workspace/db/capital";
import { Skeleton } from "@workspace/ui/components/skeleton";

import {
  listCapitalAcquisitionOptions,
  listCapitalDelegateOptions,
} from "../_lib/queries";
import { ExpensesClient } from "./_components/expenses-client";

async function ExpensesContent() {
  const [expenses, delegates, acquisitions] = await Promise.all([
    listExpenses(db),
    listCapitalDelegateOptions(),
    listCapitalAcquisitionOptions(),
  ]);

  return (
    <ExpensesClient
      expenses={expenses}
      delegates={delegates}
      acquisitions={acquisitions}
    />
  );
}

function CapitalExpensesSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true">
      <span className="sr-only">Cargando egresos AMS…</span>
      <div className="flex flex-wrap items-center justify-between gap-3" aria-hidden>
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-9 w-36" />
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

export default function CapitalExpensesPage() {
  return (
    <Suspense fallback={<CapitalExpensesSkeleton />}>
      <ExpensesContent />
    </Suspense>
  );
}

import { Suspense } from "react";

import { db } from "@workspace/db";
import { listExpenses } from "@workspace/db/capital";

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

export default function CapitalExpensesPage() {
  return (
    <Suspense
      fallback={
        <p className="text-sm text-black/60">Cargando egresos AMS…</p>
      }
    >
      <ExpensesContent />
    </Suspense>
  );
}

import { Suspense } from "react";

import { getCalendarUrl } from "@workspace/auth/urls";
import { db } from "@workspace/db";
import { listSettlements } from "@workspace/db/capital";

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

export default function CapitalSettlementsPage() {
  return (
    <Suspense
      fallback={
        <p className="text-sm text-black/60">
          Cargando competencias y remanentes…
        </p>
      }
    >
      <SettlementsContent />
    </Suspense>
  );
}

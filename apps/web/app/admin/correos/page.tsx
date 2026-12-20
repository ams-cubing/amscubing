import type { Metadata, Route } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

import { db } from "@workspace/db";
import {
  countPendingEmailFailures,
  listEmailFailures,
} from "@workspace/db/email-failures";
import type { EmailDeliveryFailureStatus } from "@workspace/db/schema";
import { ActionForm } from "@workspace/ui/components/action-form";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import { Skeleton } from "@workspace/ui/components/skeleton";

import { requireDelegateAdminPage } from "@/app/admin/_lib/admin-access";
import {
  dismissEmailFailureAction,
  retryEmailFailureAction,
  retryPendingEmailFailuresBatchAction,
} from "./actions";

export const metadata: Metadata = {
  title: "Correos fallidos | Admin AMS",
  description:
    "Revisa y reintenta correos que fallaron al enviarse por Resend.",
};

const STATUS_LABELS: Record<EmailDeliveryFailureStatus, string> = {
  pending: "Pendiente",
  sent: "Reenviado",
  dismissed: "Descartado",
};

const dateTimeFormat = new Intl.DateTimeFormat("es-MX", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "America/Mexico_City",
});

type StatusFilter = EmailDeliveryFailureStatus | "all";

function parseStatusFilter(raw: string | undefined): StatusFilter {
  if (raw === "sent" || raw === "dismissed" || raw === "all") return raw;
  return "pending";
}

async function PageContent({
  searchParams,
}: {
  searchParams: Promise<{ estado?: string }>;
}) {
  await connection();
  await requireDelegateAdminPage();

  const params = await searchParams;
  const statusFilter = parseStatusFilter(params.estado);
  const [rows, pendingCount] = await Promise.all([
    listEmailFailures(db, { status: statusFilter, limit: 200 }),
    countPendingEmailFailures(db),
  ]);

  const filterLinks: { value: StatusFilter; label: string; href: string }[] = [
    {
      value: "pending",
      label: `Pendientes (${pendingCount})`,
      href: "/admin/correos",
    },
    { value: "sent", label: "Reenviados", href: "/admin/correos?estado=sent" },
    {
      value: "dismissed",
      label: "Descartados",
      href: "/admin/correos?estado=dismissed",
    },
    { value: "all", label: "Todos", href: "/admin/correos?estado=all" },
  ];

  return (
    <div className="space-y-8">
      <section className="rounded-5.5 border border-black/10 bg-white p-6 md:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <h3 className="ams-display text-2xl leading-none text-ams-navy">
              Correos fallidos (Resend)
            </h3>
            <p className="ams-copy max-w-2xl text-sm leading-6 text-black/65">
              Cuando un correo falla al enviarse (por ejemplo, al alcanzar el
              límite diario gratuito de 100 correos en Resend), se guarda aquí
              para que puedas reintentarlo al día siguiente sin perder a los
              destinatarios.
            </p>
          </div>
          {pendingCount > 0 ? (
            <ActionForm action={retryPendingEmailFailuresBatchAction}>
              <input type="hidden" name="limit" value="90" />
              <Button type="submit" size="sm">
                Reintentar hasta {Math.min(pendingCount, 90)} pendientes
              </Button>
            </ActionForm>
          ) : null}
        </div>

        <div className="mt-6 flex flex-wrap gap-2">
          {filterLinks.map((item) => (
            <Button
              key={item.value}
              asChild
              size="sm"
              variant={statusFilter === item.value ? "default" : "outline"}
            >
              <Link href={item.href as Route} prefetch={false}>
                {item.label}
              </Link>
            </Button>
          ))}
        </div>
      </section>

      <section className="rounded-5.5 bg-ams-soft p-6 md:p-8">
        {rows.length === 0 ? (
          <p className="ams-copy text-sm text-black/55">
            No hay correos en esta vista.
          </p>
        ) : (
          <ul className="ams-copy divide-y divide-black/10 text-sm">
            {rows.map((row) => (
              <li
                key={row.id}
                className="flex flex-wrap items-start justify-between gap-4 py-4"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="break-all font-semibold text-ams-navy">
                      {row.toEmail}
                    </span>
                    <Badge
                      variant={
                        row.status === "sent"
                          ? "brand"
                          : row.status === "pending"
                            ? "destructive"
                            : "outline"
                      }
                    >
                      {STATUS_LABELS[row.status]}
                    </Badge>
                    {row.context ? (
                      <Badge variant="secondary">{row.context}</Badge>
                    ) : null}
                  </div>
                  <p className="wrap-anywhere text-ams-navy">{row.subject}</p>
                  <p className="text-xs text-black/55">
                    Intentos: {row.attempts} · Último intento:{" "}
                    {dateTimeFormat.format(new Date(row.lastAttemptAt))}
                    {row.sentAt
                      ? ` · Reenviado: ${dateTimeFormat.format(new Date(row.sentAt))}`
                      : ""}
                  </p>
                  {row.errorCode || row.errorMessage ? (
                    <p className="font-mono text-xs wrap-anywhere text-red-700">
                      {[row.errorCode, row.errorMessage]
                        .filter(Boolean)
                        .join(": ")}
                    </p>
                  ) : null}
                </div>

                {row.status === "pending" ? (
                  <div className="flex shrink-0 items-center gap-2">
                    <ActionForm action={retryEmailFailureAction}>
                      <input type="hidden" name="id" value={row.id} />
                      <Button type="submit" size="sm" variant="outline">
                        Reintentar
                      </Button>
                    </ActionForm>
                    <ActionForm action={dismissEmailFailureAction}>
                      <input type="hidden" name="id" value={row.id} />
                      <Button type="submit" size="sm" variant="ghost">
                        Descartar
                      </Button>
                    </ActionForm>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function AdminFailedEmailsSkeleton() {
  return (
    <div className="space-y-8" aria-busy="true">
      <span className="sr-only">Cargando…</span>
      <section
        className="rounded-5.5 border border-black/10 bg-white p-6 md:p-8"
        aria-hidden
      >
        <div className="space-y-2">
          <Skeleton className="h-7 w-64" />
          <Skeleton className="h-4 w-full max-w-2xl" />
          <Skeleton className="h-4 w-2/3 max-w-xl" />
        </div>
        <div className="mt-6 flex flex-wrap gap-2">
          <Skeleton className="h-8 w-24" />
          <Skeleton className="h-8 w-24" />
          <Skeleton className="h-8 w-24" />
        </div>
      </section>
      <section className="rounded-5.5 bg-ams-soft p-6 md:p-8" aria-hidden>
        <div className="divide-y divide-black/10">
          {[1, 2, 3].map((i) => (
            <div key={i} className="space-y-2 py-4">
              <Skeleton className="h-5 w-64 bg-ams-navy/10" />
              <Skeleton className="h-4 w-80 max-w-full bg-ams-navy/10" />
              <Skeleton className="h-3.5 w-52 bg-ams-navy/10" />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export default function AdminFailedEmailsPage({
  searchParams,
}: {
  searchParams: Promise<{ estado?: string }>;
}) {
  return (
    <Suspense fallback={<AdminFailedEmailsSkeleton />}>
      <PageContent searchParams={searchParams} />
    </Suspense>
  );
}

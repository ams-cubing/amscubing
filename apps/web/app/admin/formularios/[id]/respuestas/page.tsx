import type { Metadata } from "next";
import Link from "next/link";
import type { Route } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { formatEquipmentDate } from "@workspace/db/equipment-labels";
import {
  isFormFileAnswer,
  isFormOtherAnswer,
  type FormAnswers,
  type FormField,
} from "@workspace/db/forms";
import { Button } from "@workspace/ui/components/button";

import { requireDelegateAdminPage } from "@/app/admin/_lib/admin-access";

import {
  getAdminForm,
  getFormResponse,
  listFormResponseCompetitions,
  listFormResponses,
} from "../../queries";

export const metadata: Metadata = {
  title: "Respuestas | Admin AMS",
};

function formatAnswer(
  field: FormField | undefined,
  value: FormAnswers[string] | undefined,
) {
  if (value == null) return "—";
  if (typeof value === "boolean") return value ? "Sí" : "No";
  if (typeof value === "number") {
    if (field?.type === "scale") {
      return `${value} / ${field.max ?? 5}`;
    }
    return String(value);
  }
  if (typeof value === "string") {
    if (field?.type === "single_choice") {
      return field.options?.find((o) => o.id === value)?.label ?? value;
    }
    return value;
  }
  if (Array.isArray(value)) {
    if (field?.type === "multi_choice") {
      return value
        .map((id) => field.options?.find((o) => o.id === id)?.label ?? id)
        .join(", ");
    }
    return value.join(", ");
  }
  if (isFormOtherAnswer(value)) {
    return `Otros: ${value.other}`;
  }
  if (isFormFileAnswer(value)) {
    return `${value.name} (${value.url})`;
  }
  if (field?.type === "matrix" && typeof value === "object") {
    const colLabels = new Map(
      (field.columns ?? []).map((c) => [c.id, c.label]),
    );
    const lines = (field.rows ?? [])
      .map((row) => {
        const colId = (value as Record<string, string>)[row.id];
        if (!colId) return null;
        return `${row.label}: ${colLabels.get(colId) ?? colId}`;
      })
      .filter((line): line is string => Boolean(line));
    return lines.length > 0 ? lines.join("\n") : "—";
  }
  return String(value);
}

async function PageContent({
  formId,
  responseId,
  competitionId,
}: {
  formId: number;
  responseId: number | null;
  competitionId: number | null;
}) {
  await connection();
  await requireDelegateAdminPage();
  const form = await getAdminForm(formId);
  if (!form) notFound();

  const [responses, formCompetitions] = await Promise.all([
    listFormResponses(formId, competitionId),
    listFormResponseCompetitions(formId),
  ]);
  const detail =
    responseId != null ? await getFormResponse(formId, responseId) : null;
  if (responseId != null && !detail) notFound();

  const fieldsById = new Map(
    (detail?.fields ?? []).map((field) => [field.id, field]),
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="ams-heading text-sm font-bold uppercase tracking-[0.12em] text-ams-orange">
            Formularios
          </p>
          <h2 className="ams-display mt-2 text-3xl leading-none text-ams-navy">
            Respuestas · {form.title}
          </h2>
        </div>
        <Button asChild variant="outline">
          <Link href={`/admin/formularios/${form.id}` as Route} prefetch={false}>
            Volver al formulario
          </Link>
        </Button>
      </div>

      {formCompetitions.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-semibold text-ams-navy">Competencia:</span>
          <Button
            asChild
            size="sm"
            variant={competitionId == null ? "default" : "outline"}
          >
            <Link
              href={`/admin/formularios/${formId}/respuestas` as Route}
              prefetch={false}
            >
              Todas
            </Link>
          </Button>
          {formCompetitions.map((comp) => (
            <Button
              key={comp.id}
              asChild
              size="sm"
              variant={competitionId === comp.id ? "default" : "outline"}
            >
              <Link
                href={
                  `/admin/formularios/${formId}/respuestas?competencia=${comp.id}` as Route
                }
                prefetch={false}
              >
                {comp.name}
              </Link>
            </Button>
          ))}
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <section className="rounded-5.5 border border-black/10 bg-white p-6">
          {responses.length === 0 ? (
            <p className="ams-copy text-sm text-black/55">
              Todavía no hay respuestas.
            </p>
          ) : (
            <ul className="divide-y divide-black/10 text-sm">
              {responses.map((row) => {
                const params = new URLSearchParams({ respuesta: String(row.id) });
                if (competitionId != null) {
                  params.set("competencia", String(competitionId));
                }
                return (
                  <li key={row.id} className="py-3">
                    <Link
                      href={
                        `/admin/formularios/${formId}/respuestas?${params.toString()}` as Route
                      }
                      className="font-bold text-ams-navy hover:underline"
                      prefetch={false}
                    >
                      {row.respondentName ?? "Anónimo"}
                    </Link>
                    <p className="text-xs text-black/55">
                      v{row.version}
                      {" · "}
                      {formatEquipmentDate(row.createdAt)}
                      {row.competitionName ? ` · ${row.competitionName}` : null}
                      {row.respondentEmail ? ` · ${row.respondentEmail}` : null}
                      {row.respondentWcaId ? ` · ${row.respondentWcaId}` : null}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="rounded-5.5 bg-ams-soft p-6">
          {!detail ? (
            <p className="ams-copy text-sm text-black/55">
              Elige una respuesta para ver el detalle.
            </p>
          ) : (
            <div className="space-y-4">
              <div>
                <h3 className="ams-display text-xl text-ams-navy">
                  {detail.respondentName ?? "Anónimo"}
                </h3>
                <p className="text-xs text-black/55">
                  v{detail.version} · {formatEquipmentDate(detail.createdAt)}
                  {detail.competitionName ? ` · ${detail.competitionName}` : null}
                </p>
              </div>
              <dl className="space-y-3 text-sm">
                {detail.fields
                  .filter((field) => field.type !== "section")
                  .map((field) => (
                    <div key={field.id}>
                      <dt className="font-bold text-ams-navy">{field.label}</dt>
                      <dd className="mt-1 whitespace-pre-wrap text-black/75">
                        {formatAnswer(
                          fieldsById.get(field.id),
                          detail.answers[field.id],
                        )}
                      </dd>
                    </div>
                  ))}
              </dl>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

async function PageFromParams({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ respuesta?: string; competencia?: string }>;
}) {
  const { id } = await params;
  const { respuesta, competencia } = await searchParams;
  const formId = Number(id);
  if (!Number.isInteger(formId) || formId <= 0) notFound();
  const responseId =
    respuesta != null && Number.isInteger(Number(respuesta))
      ? Number(respuesta)
      : null;
  const competitionId =
    competencia != null && Number.isInteger(Number(competencia))
      ? Number(competencia)
      : null;
  return (
    <PageContent
      formId={formId}
      responseId={responseId}
      competitionId={competitionId}
    />
  );
}

export default function FormRespuestasPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ respuesta?: string; competencia?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="h-64 animate-pulse rounded-5.5 bg-ams-soft" aria-hidden />
      }
    >
      <PageFromParams params={params} searchParams={searchParams} />
    </Suspense>
  );
}

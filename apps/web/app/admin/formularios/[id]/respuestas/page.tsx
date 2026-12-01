import type { Metadata } from "next";
import Link from "next/link";
import type { Route } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { formatEquipmentDate } from "@workspace/db/equipment-labels";
import type { FormAnswers, FormField } from "@workspace/db/forms";
import { Button } from "@workspace/ui/components/button";

import { requireDelegateAdminPage } from "@/app/admin/_lib/admin-access";

import { getAdminForm, getFormResponse, listFormResponses } from "../../queries";

export const metadata: Metadata = {
  title: "Respuestas | Admin AMS",
};

function formatAnswer(
  field: FormField | undefined,
  value: FormAnswers[string] | undefined,
) {
  if (value == null) return "—";
  if (typeof value === "boolean") return value ? "Sí" : "No";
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
  if (typeof value === "object" && "url" in value) {
    return `${value.name} (${value.url})`;
  }
  return String(value);
}

async function PageContent({
  formId,
  responseId,
}: {
  formId: number;
  responseId: number | null;
}) {
  await connection();
  await requireDelegateAdminPage();
  const form = await getAdminForm(formId);
  if (!form) notFound();

  const responses = await listFormResponses(formId);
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

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <section className="rounded-5.5 border border-black/10 bg-white p-6">
          {responses.length === 0 ? (
            <p className="ams-copy text-sm text-black/55">
              Todavía no hay respuestas.
            </p>
          ) : (
            <ul className="divide-y divide-black/10 text-sm">
              {responses.map((row) => (
                <li key={row.id} className="py-3">
                  <Link
                    href={
                      `/admin/formularios/${formId}/respuestas?respuesta=${row.id}` as Route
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
                    {row.respondentEmail ? ` · ${row.respondentEmail}` : null}
                    {row.respondentWcaId ? ` · ${row.respondentWcaId}` : null}
                  </p>
                </li>
              ))}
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
                </p>
              </div>
              <dl className="space-y-3 text-sm">
                {detail.fields.map((field) => (
                  <div key={field.id}>
                    <dt className="font-bold text-ams-navy">{field.label}</dt>
                    <dd className="mt-1 whitespace-pre-wrap text-black/75">
                      {formatAnswer(fieldsById.get(field.id), detail.answers[field.id])}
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
  searchParams: Promise<{ respuesta?: string }>;
}) {
  const { id } = await params;
  const { respuesta } = await searchParams;
  const formId = Number(id);
  if (!Number.isInteger(formId) || formId <= 0) notFound();
  const responseId =
    respuesta != null && Number.isInteger(Number(respuesta))
      ? Number(respuesta)
      : null;
  return <PageContent formId={formId} responseId={responseId} />;
}

export default function FormRespuestasPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ respuesta?: string }>;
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

import type { Metadata } from "next";
import Link from "next/link";
import type { Route } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

import { formatEquipmentDate } from "@workspace/db/equipment-labels";
import { Button } from "@workspace/ui/components/button";

import { requireDelegateAdminPage } from "@/app/admin/_lib/admin-access";

import { listAdminForms } from "./queries";

export const metadata: Metadata = {
  title: "Formularios | Admin AMS",
  description: "Crea y publica formularios AMS reutilizables.",
};

const STATUS_LABEL: Record<string, string> = {
  draft: "Borrador",
  published: "Publicado",
  archived: "Archivado",
};

async function PageContent() {
  await connection();
  await requireDelegateAdminPage();
  const forms = await listAdminForms();

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="ams-display text-3xl leading-none text-ams-navy">
            Formularios
          </h2>
          <p className="ams-copy mt-2 max-w-2xl text-sm leading-6 text-black/65">
            Define formularios, publícalos y comparte el enlace público. Las
            respuestas quedan en AMS.
          </p>
        </div>
        <Button asChild>
          <Link href={"/admin/formularios/nuevo" as Route}>Nuevo formulario</Link>
        </Button>
      </div>

      <section className="rounded-5.5 border border-black/10 bg-white p-6 md:p-8">
        {forms.length === 0 ? (
          <p className="ams-copy text-sm text-black/55">
            Todavía no hay formularios. Crea el primero.
          </p>
        ) : (
          <ul className="ams-copy divide-y divide-black/10 text-sm">
            {forms.map((form) => (
              <li
                key={form.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div className="min-w-0">
                  <Link
                    href={`/admin/formularios/${form.id}` as Route}
                    className="font-bold text-ams-navy hover:underline"
                    prefetch={false}
                  >
                    {form.title}
                  </Link>
                  <p className="break-all text-xs text-black/55">
                    /formularios/{form.slug}
                    {" · "}
                    {STATUS_LABEL[form.status] ?? form.status}
                    {form.publishedVersion
                      ? ` · v${form.publishedVersion}`
                      : null}
                    {` · ${form.responseCount} respuesta${form.responseCount === 1 ? "" : "s"}`}
                    {` · ${formatEquipmentDate(form.updatedAt)}`}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button asChild size="sm" variant="outline">
                    <Link
                      href={`/admin/formularios/${form.id}` as Route}
                      prefetch={false}
                    >
                      Editar
                    </Link>
                  </Button>
                  <Button asChild size="sm" variant="outline">
                    <Link
                      href={`/admin/formularios/${form.id}/respuestas` as Route}
                      prefetch={false}
                    >
                      Respuestas
                    </Link>
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export default function AdminFormulariosPage() {
  return (
    <Suspense
      fallback={
        <div className="h-64 animate-pulse rounded-5.5 bg-ams-soft" aria-hidden />
      }
    >
      <PageContent />
    </Suspense>
  );
}

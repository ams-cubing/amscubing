import type { Metadata } from "next";
import Link from "next/link";
import type { Route } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { ActionForm } from "@workspace/ui/components/action-form";
import { Button } from "@workspace/ui/components/button";
import { Checkbox } from "@workspace/ui/components/checkbox";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { Textarea } from "@workspace/ui/components/textarea";

import { requireDelegateAdminPage } from "@/app/admin/_lib/admin-access";
import { getWebUrl } from "@/lib/urls";

import {
  archiveFormAction,
  publishFormAction,
  updateFormAction,
} from "../actions";
import { FieldEditor } from "../_components/field-editor";
import { getAdminForm } from "../queries";

export const metadata: Metadata = {
  title: "Editar formulario | Admin AMS",
};

async function PageContent({ formId }: { formId: number }) {
  await connection();
  await requireDelegateAdminPage();
  const form = await getAdminForm(formId);
  if (!form) notFound();

  const publicUrl = `${getWebUrl()}/formularios/${form.slug}`;
  const archived = form.status === "archived";

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="ams-heading text-sm font-bold uppercase tracking-[0.12em] text-ams-orange">
            Formularios
          </p>
          <h2 className="ams-display mt-2 text-3xl leading-none text-ams-navy">
            {form.title}
          </h2>
          <p className="ams-copy mt-2 text-sm text-black/65">
            Estado: {form.status}
            {form.publishedVersion
              ? ` · publicado v${form.publishedVersion.version}`
              : " · sin publicar"}
          </p>
          {form.status === "published" ? (
            <p className="ams-copy mt-1 break-all text-sm">
              Público:{" "}
              <Link
                href={`/formularios/${form.slug}` as Route}
                className="font-bold text-ams-navy underline"
                prefetch={false}
              >
                {publicUrl}
              </Link>
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link
              href={`/admin/formularios/${form.id}/respuestas` as Route}
              prefetch={false}
            >
              Respuestas
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={"/admin/formularios" as Route}>Volver</Link>
          </Button>
        </div>
      </div>

      <section className="rounded-5.5 border border-black/10 bg-white p-6 md:p-8">
        <ActionForm action={updateFormAction} className="space-y-6">
          <input type="hidden" name="formId" value={form.id} />
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="title">Título</Label>
              <Input
                id="title"
                name="title"
                defaultValue={form.title}
                required
                maxLength={200}
                disabled={archived}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="slug">Slug</Label>
              <Input
                id="slug"
                name="slug"
                defaultValue={form.slug}
                required
                maxLength={80}
                disabled={archived}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="description">Descripción</Label>
            <Textarea
              id="description"
              name="description"
              defaultValue={form.description ?? ""}
              rows={4}
              disabled={archived}
            />
          </div>
          <div className="flex flex-wrap gap-6">
            {(
              [
                {
                  name: "requireSignIn",
                  label: "Requiere iniciar sesión",
                  checked: form.requireSignIn,
                },
                {
                  name: "oneResponsePerUser",
                  label: "Una respuesta por usuario",
                  checked: form.oneResponsePerUser,
                },
                {
                  name: "requireCompetition",
                  label: "Requiere competencia (?competencia=)",
                  checked: form.requireCompetition,
                },
              ] as const
            ).map((option) => (
              <div key={option.name} className="flex items-center gap-2">
                <Checkbox
                  id={option.name}
                  name={option.name}
                  value="1"
                  defaultChecked={option.checked}
                  disabled={archived}
                />
                <Label htmlFor={option.name} className="font-normal">
                  {option.label}
                </Label>
              </div>
            ))}
          </div>

          <div className="space-y-3">
            <h3 className="ams-display text-xl text-ams-navy">Campos</h3>
            {archived ? (
              <pre className="overflow-auto rounded-2xl bg-ams-soft p-4 text-xs">
                {JSON.stringify(form.draftFields, null, 2)}
              </pre>
            ) : (
              <FieldEditor
                name="draftFields"
                initialFields={form.draftFields ?? []}
              />
            )}
          </div>

          {!archived ? (
            <Button type="submit">Guardar borrador</Button>
          ) : null}
        </ActionForm>
      </section>

      {!archived ? (
        <section className="flex flex-wrap gap-3 rounded-5.5 bg-ams-soft p-6">
          <ActionForm action={publishFormAction}>
            <input type="hidden" name="formId" value={form.id} />
            <Button type="submit">Publicar versión</Button>
          </ActionForm>
          <ActionForm action={archiveFormAction}>
            <input type="hidden" name="formId" value={form.id} />
            <Button type="submit" variant="outline">
              Archivar
            </Button>
          </ActionForm>
        </section>
      ) : null}
    </div>
  );
}

async function PageFromParams({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const formId = Number(id);
  if (!Number.isInteger(formId) || formId <= 0) notFound();
  return <PageContent formId={formId} />;
}

export default function EditFormularioPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="h-64 animate-pulse rounded-5.5 bg-ams-soft" aria-hidden />
      }
    >
      <PageFromParams params={params} />
    </Suspense>
  );
}

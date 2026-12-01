import type { Metadata } from "next";
import Link from "next/link";
import type { Route } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

import { ActionForm } from "@workspace/ui/components/action-form";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { Textarea } from "@workspace/ui/components/textarea";

import { requireDelegateAdminPage } from "@/app/admin/_lib/admin-access";

import { createFormAction } from "../actions";

export const metadata: Metadata = {
  title: "Nuevo formulario | Admin AMS",
};

async function PageContent() {
  await connection();
  await requireDelegateAdminPage();

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div>
        <p className="ams-heading text-sm font-bold uppercase tracking-[0.12em] text-ams-orange">
          Formularios
        </p>
        <h2 className="ams-display mt-2 text-3xl leading-none text-ams-navy">
          Nuevo formulario
        </h2>
      </div>

      <section className="rounded-5.5 border border-black/10 bg-white p-6 md:p-8">
        <ActionForm action={createFormAction} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="title">Título</Label>
            <Input id="title" name="title" required maxLength={200} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="slug">Slug (URL)</Label>
            <Input
              id="slug"
              name="slug"
              required
              maxLength={80}
              placeholder="responsabilidades-organizador"
            />
            <p className="text-xs text-black/55">
              Quedará en /formularios/tu-slug
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="description">Descripción (opcional)</Label>
            <Textarea id="description" name="description" rows={4} />
          </div>
          <div className="flex flex-wrap gap-3">
            <Button type="submit">Crear</Button>
            <Button asChild type="button" variant="outline">
              <Link href={"/admin/formularios" as Route}>Cancelar</Link>
            </Button>
          </div>
        </ActionForm>
      </section>
    </div>
  );
}

export default function NuevoFormularioPage() {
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

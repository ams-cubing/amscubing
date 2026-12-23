import type { Metadata } from "next";
import { connection } from "next/server";
import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { notFound, unauthorized } from "next/navigation";
import { Suspense } from "react";

import { db } from "@workspace/db";
import { amsFormResponses, amsForms, competitions } from "@workspace/db/schema";
import { AmsSignInLink } from "@workspace/ui/components/ams-sign-in-link";

import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { auth } from "@/lib/auth";
import { getCrossAppSignInUrl, getWebUrl } from "@/lib/urls";

import { FormFill } from "./_components/form-fill";

type PageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ competencia?: string }>;
};

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const form = await db.query.amsForms.findFirst({
    where: eq(amsForms.slug, slug.trim().toLowerCase()),
    columns: { title: true, description: true, status: true },
  });
  if (!form || form.status !== "published") {
    return { title: "Formulario | AMS Cubing" };
  }
  return {
    title: `${form.title} | AMS Cubing`,
    description: form.description ?? undefined,
  };
}

async function PageContent({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const { competencia } = await searchParams;
  await connection();

  const form = await db.query.amsForms.findFirst({
    where: eq(amsForms.slug, slug.trim().toLowerCase()),
    with: {
      publishedVersion: true,
    },
  });

  if (
    !form ||
    form.status !== "published" ||
    !form.publishedVersionId ||
    !form.publishedVersion
  ) {
    notFound();
  }

  let competition: { id: number; name: string | null } | null = null;
  if (competencia && /^\d+$/.test(competencia.trim())) {
    const compId = Number(competencia.trim());
    const found = await db.query.competitions.findFirst({
      where: eq(competitions.id, compId),
      columns: { id: true, name: true },
    });
    if (found) {
      competition = found;
    }
  }

  const session = await auth.api.getSession({ headers: await headers() });
  const userId = session?.user?.id ?? null;

  if (form.requireSignIn && !userId) {
    unauthorized();
  }

  let alreadySubmitted = false;
  if (form.oneResponsePerUser && userId) {
    const existing = await db.query.amsFormResponses.findFirst({
      where: and(
        eq(amsFormResponses.formId, form.id),
        eq(amsFormResponses.respondentUserId, userId),
      ),
      columns: { id: true },
    });
    alreadySubmitted = Boolean(existing);
  }

  const returnPath = competition
    ? `/formularios/${form.slug}?competencia=${competition.id}`
    : `/formularios/${form.slug}`;
  const signInHref = getCrossAppSignInUrl(`${getWebUrl()}${returnPath}`);

  return (
    <main className="flex min-h-dvh flex-col">
      <SiteNav />
      <section className="border-b border-black/10 bg-ams-navy py-12 text-white">
        <div className="ams-container max-w-3xl">
          <p className="ams-heading mb-2 text-sm font-bold uppercase tracking-[0.12em] text-ams-orange">
            {competition ? form.title : "Formulario AMS"}
          </p>
          <h1 className="ams-display text-[clamp(2rem,5vw,3rem)] leading-none">
            {competition?.name ?? form.title}
          </h1>
          {form.description ? (
            <p className="ams-copy mt-4 whitespace-pre-wrap text-base leading-7 text-white/75">
              {form.description}
            </p>
          ) : null}
        </div>
      </section>

      <div className="ams-container max-w-3xl py-12 md:py-16">
        {form.requireCompetition && !competition ? (
          <div className="rounded-5.5 border border-black/10 bg-white p-6 md:p-8">
            <h2 className="ams-display text-2xl text-ams-navy">
              Enlace de competencia requerido
            </h2>
            <p className="ams-copy mt-2 text-sm text-black/65">
              Este formulario debe abrirse desde el enlace enviado para una
              competencia específica.
            </p>
          </div>
        ) : alreadySubmitted ? (
          <div className="rounded-5.5 border border-black/10 bg-white p-6 md:p-8">
            <h2 className="ams-display text-2xl text-ams-navy">
              Ya respondiste
            </h2>
            <p className="ams-copy mt-2 text-sm text-black/65">
              Este formulario solo admite una respuesta por cuenta.
            </p>
          </div>
        ) : (
          <>
            {!userId && !form.requireSignIn ? (
              <div className="mb-6 rounded-5.5 bg-ams-soft p-4 text-sm">
                <p className="mb-3">
                  Puedes enviar sin cuenta, o iniciar sesión para asociar tu
                  respuesta.
                </p>
                <AmsSignInLink href={signInHref} label="Iniciar sesión" />
              </div>
            ) : null}
            <FormFill
              slug={form.slug}
              fields={form.publishedVersion.fields}
              competitionId={competition?.id ?? null}
            />
          </>
        )}
      </div>
      <SiteFooter />
    </main>
  );
}

export default function FormularioPublicPage(props: PageProps) {
  return (
    <Suspense
      fallback={
        <div className="ams-container max-w-3xl py-16">
          <div className="h-64 animate-pulse rounded-5.5 bg-ams-soft" />
        </div>
      }
    >
      <PageContent params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

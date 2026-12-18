import Link from "next/link";
import type { Route } from "next";
import { Suspense } from "react";
import { forbidden } from "next/navigation";

import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";

import { getAdminAccess } from "./_lib/admin-access";

const TAB_CLASS =
  "ams-heading rounded-full border border-white/25 bg-white/10 px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-white/20";

async function AdminShell({ children }: { children: React.ReactNode }) {
  const access = await getAdminAccess();

  if (!access) {
    forbidden();
  }

  return (
    <>
      <SiteNav />
      <section className="border-b border-black/10 bg-ams-navy py-10 text-white">
        <div className="ams-container max-w-280">
          <p className="ams-heading mb-2 text-sm font-bold uppercase tracking-[0.12em] text-ams-orange">
            Administración
          </p>
          <h1 className="ams-display text-[clamp(2rem,5vw,3.5rem)] leading-none">
            Panel AMS
          </h1>
          <p className="ams-copy mt-3 max-w-2xl text-base leading-7 text-white/75">
            {access.isDelegate
              ? "Gestiona perfiles públicos, redes, inventario, organizadores, beta, formularios y permisos del equipo AMS."
              : "Gestiona los permisos del equipo AMS."}
          </p>
          <nav className="mt-6 flex flex-wrap gap-3">
            {access.isDelegate && (
              <>
                <Link href="/admin/delegados" className={TAB_CLASS}>
                  Delegados
                </Link>
                <Link href="/admin/redes" className={TAB_CLASS}>
                  Redes
                </Link>
                <Link
                  href={"/admin/tabuladores" as Route}
                  className={TAB_CLASS}
                >
                  Tabuladores
                </Link>
                <Link href={"/admin/equipo" as Route} className={TAB_CLASS}>
                  Equipo
                </Link>
                <Link href={"/admin/capital" as Route} className={TAB_CLASS}>
                  Capital
                </Link>
                <Link
                  href={"/admin/varias-competencias" as Route}
                  className={TAB_CLASS}
                >
                  Varias competencias
                </Link>
                <Link href={"/admin/beta" as Route} className={TAB_CLASS}>
                  Beta
                </Link>
                <Link
                  href={"/admin/formularios" as Route}
                  className={TAB_CLASS}
                >
                  Formularios
                </Link>
              </>
            )}
            <Link href="/admin/permisos" className={TAB_CLASS}>
              Permisos
            </Link>
            <Link
              href="/cuenta"
              className="ams-heading rounded-full border border-transparent px-4 py-2 text-sm font-bold text-white/70 transition-colors hover:text-white"
            >
              Volver a cuenta
            </Link>
          </nav>
        </div>
      </section>
      <div className="ams-container max-w-280 py-12 md:py-16">{children}</div>
      <SiteFooter />
    </>
  );
}

function AdminShellFallback() {
  return (
    <div className="ams-container max-w-280 space-y-4 py-16" aria-hidden>
      <div className="h-8 w-64 animate-pulse rounded bg-ams-soft" />
      <div className="h-4 w-96 animate-pulse rounded bg-ams-soft" />
      <div className="h-64 w-full animate-pulse rounded-5.5 bg-ams-soft" />
    </div>
  );
}

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <main>
      <Suspense fallback={<AdminShellFallback />}>
        <AdminShell>{children}</AdminShell>
      </Suspense>
    </main>
  );
}

import Link from "next/link";
import { Suspense } from "react";
import { forbidden } from "next/navigation";

import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";

import { AdminNav } from "./_components/admin-nav";
import { getAdminAccess } from "./_lib/admin-access";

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
            <Link
              href="/admin"
              className="transition-colors hover:text-ams-orange"
            >
              Panel AMS
            </Link>
          </h1>
          <p className="ams-copy mt-3 max-w-2xl text-base leading-7 text-white/75">
            {access.isDelegate
              ? "Gestiona la comunidad, las competencias, los recursos y los accesos del equipo AMS."
              : "Gestiona los permisos del equipo AMS."}
          </p>
          <AdminNav isDelegate={access.isDelegate} />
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
      <div className="h-4 w-full max-w-96 animate-pulse rounded bg-ams-soft" />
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
    <main className="flex min-h-dvh flex-col">
      <Suspense fallback={<AdminShellFallback />}>
        <AdminShell>{children}</AdminShell>
      </Suspense>
    </main>
  );
}

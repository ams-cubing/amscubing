import type { Metadata } from "next";
import { Suspense } from "react";

import { PageHero } from "@/components/page-hero";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";

import { AccountBodyFallback } from "./_components/account-body-fallback";
import { AccountHeader } from "./_components/account-header";
import { OnboardingChecklist } from "./_components/onboarding-checklist";
import { OrganizerRemanentes } from "./_components/organizer-remanentes";
import { ProfileOverview } from "./_components/profile-overview";
import { getProfileLevel, loadAccountData } from "./_lib/account-data";

export const metadata: Metadata = {
  title: "Mi perfil | Asociación Mexicana de Speedcubing",
  description:
    "Acceso con cuenta WCA y centro de acciones para competidores, delegados y editores de AMS.",
};

export default function AccountPage() {
  return (
    <main className="flex min-h-dvh flex-col">
      <SiteNav />
      <PageHero
        eyebrow="Comunidad AMS"
        title="Mi perfil AMS"
        description="Tu información, tus vinculaciones y tus permisos. Un mismo perfil para toda la comunidad AMS."
      />
      <section className="bg-white py-16 md:py-20">
        <div className="ams-container max-w-280">
          <Suspense fallback={<AccountBodyFallback />}>
            <AccountBody />
          </Suspense>
        </div>
      </section>
      <SiteFooter />
    </main>
  );
}

async function AccountBody() {
  const data = await loadAccountData();
  const { user } = data;

  return (
    <>
      <AccountHeader
        user={user}
        profileLevel={getProfileLevel(data)}
        hasWcaAccount={Boolean(data.wcaAccount)}
      />

      {user && (
        <>
          <OnboardingChecklist user={user} data={data} />
          <ProfileOverview user={user} data={data} />
        </>
      )}

      {user && (
        <Suspense fallback={null}>
          <OrganizerRemanentes userId={user.id} wcaId={user.wcaId} />
        </Suspense>
      )}
    </>
  );
}

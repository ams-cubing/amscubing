import { Suspense } from "react";
import { headers } from "next/headers";
import { unauthorized } from "next/navigation";

import { auth } from "@/lib/auth";

import { MisCompetenciasSubnav } from "./_components/mis-competencias-subnav";

async function MisCompetenciasGuard({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth.api.getSession({
    headers: await headers(),
  });
  if (!session?.user) unauthorized();

  return (
    <>
      <Suspense fallback={null}>
        <MisCompetenciasSubnav />
      </Suspense>
      {children}
    </>
  );
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={null}>
      <MisCompetenciasGuard>{children}</MisCompetenciasGuard>
    </Suspense>
  );
}

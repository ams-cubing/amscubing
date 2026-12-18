import { requireDelegateAdminPage } from "@/app/admin/_lib/admin-access";

import { CapitalNav } from "./_components/capital-nav";

export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireDelegateAdminPage();

  return (
    <div className="space-y-6">
      <CapitalNav />
      {children}
    </div>
  );
}

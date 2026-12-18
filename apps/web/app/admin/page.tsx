import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { forbidden } from "next/navigation";

import { getAdminGroups } from "./_components/admin-sections";
import { getAdminAccess } from "./_lib/admin-access";

export default async function AdminHomePage() {
  const access = await getAdminAccess();
  if (!access) {
    forbidden();
  }

  const groups = getAdminGroups(access.isDelegate);

  return (
    <div className="space-y-12">
      {groups.map((group) => (
        <section key={group.title} aria-labelledby={`admin-group-${group.title}`}>
          <p
            id={`admin-group-${group.title}`}
            className="ams-heading mb-4 text-xs font-bold uppercase tracking-[0.14em] text-ams-red"
          >
            {group.title}
          </p>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {group.items.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="group flex flex-col justify-between rounded-3xl border border-black/10 bg-ams-soft/60 p-6 transition-colors hover:border-ams-navy/30 hover:bg-ams-soft"
                >
                  <div>
                    <div className="mb-4 inline-flex size-11 items-center justify-center rounded-full bg-ams-red text-white">
                      <Icon className="size-5" aria-hidden />
                    </div>
                    <h2 className="ams-display text-xl leading-tight text-ams-navy">
                      {item.label}
                    </h2>
                    <p className="ams-copy mt-2 text-sm leading-6 text-black/65">
                      {item.description}
                    </p>
                  </div>
                  <span className="ams-heading mt-5 inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.1em] text-ams-navy transition-colors group-hover:text-ams-red">
                    Abrir
                    <ArrowRight
                      className="size-3.5 transition-transform group-hover:translate-x-0.5"
                      aria-hidden
                    />
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

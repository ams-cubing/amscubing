"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@workspace/ui/lib/utils";

import { getAdminGroups } from "./admin-sections";

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AdminNav({ isDelegate }: { isDelegate: boolean }) {
  const pathname = usePathname() ?? "";
  const groups = getAdminGroups(isDelegate);

  return (
    <nav
      aria-label="Secciones del Panel AMS"
      className="-mx-4 mt-8 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-5 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-4"
    >
      {groups.map((group) => (
        <div key={group.title} className="contents sm:block">
          <p className="ams-heading mb-2.5 hidden text-xs font-bold uppercase tracking-[0.14em] text-white/50 sm:block">
            {group.title}
          </p>
          <ul className="contents sm:grid sm:gap-1.5">
            {group.items.map((item) => {
              const active = isActive(pathname, item.href);
              const Icon = item.icon;
              return (
                <li key={item.href} className="shrink-0">
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "ams-heading flex items-center gap-2.5 whitespace-nowrap rounded-xl border px-3.5 py-2.5 text-sm font-bold transition-colors sm:whitespace-normal",
                      active
                        ? "border-white bg-white text-ams-navy"
                        : "border-white/15 bg-white/5 text-white hover:border-white/35 hover:bg-white/10",
                    )}
                  >
                    <Icon
                      className={cn(
                        "size-4 shrink-0",
                        active ? "text-ams-red" : "text-ams-orange",
                      )}
                      aria-hidden
                    />
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

"use client";

import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS: { href: Route; label: string }[] = [
  { href: "/admin/capital" as Route, label: "Resumen" },
  {
    href: "/admin/capital/competencias" as Route,
    label: "Competencias y remanentes",
  },
  { href: "/admin/capital/egresos" as Route, label: "Egresos AMS" },
];

export function CapitalNav() {
  const pathname = usePathname();

  return (
    <div className="border-b border-black/10 pb-3">
      <nav className="flex flex-wrap gap-2" aria-label="Capital AMS">
        {ITEMS.map((item) => {
          const active =
            item.href === ("/admin/capital" as Route)
              ? pathname === "/admin/capital"
              : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={
                active
                  ? "rounded-full bg-ams-navy px-3.5 py-1.5 text-sm font-semibold text-white"
                  : "rounded-full border border-black/15 px-3.5 py-1.5 text-sm font-medium text-ams-navy transition-colors hover:bg-black/5"
              }
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

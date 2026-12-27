"use client";

import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

import { cn } from "@workspace/ui/lib/utils";

const LINKS = [
  { href: "/mis-competencias", label: "Competencias" },
  { href: "/mis-competencias/remanentes", label: "Remanentes" },
  { href: "/mis-competencias/correos", label: "Correos" },
] as const;

function isActivePath(pathname: string, href: string) {
  if (href === "/mis-competencias") return pathname === "/mis-competencias";
  if (href === "/mis-competencias/correos") {
    return (
      pathname === href ||
      pathname.startsWith(`${href}/`) ||
      /^\/mis-competencias\/\d+\/correos(\/|$)/.test(pathname)
    );
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

function MisCompetenciasSubnavShell({ pathname }: { pathname: string | null }) {
  const activePath = pathname ?? "";

  return (
    <nav
      aria-label="Mis competencias"
      className="border-b border-border bg-card"
    >
      <div className="mx-auto flex items-center gap-1 overflow-x-auto px-4 py-2 md:px-5">
        {LINKS.map((item) => (
          <Link
            key={item.href}
            href={item.href as Route}
            className={cn(
              "inline-flex shrink-0 items-center whitespace-nowrap rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors",
              pathname != null && isActivePath(activePath, item.href)
                ? "bg-accent text-foreground"
                : "text-muted-foreground hover:bg-accent/70 hover:text-foreground",
            )}
          >
            {item.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}

function MisCompetenciasSubnavWithPath() {
  const pathname = usePathname() ?? "/mis-competencias";
  return <MisCompetenciasSubnavShell pathname={pathname} />;
}

export function MisCompetenciasSubnav() {
  return (
    <Suspense fallback={<MisCompetenciasSubnavShell pathname={null} />}>
      <MisCompetenciasSubnavWithPath />
    </Suspense>
  );
}

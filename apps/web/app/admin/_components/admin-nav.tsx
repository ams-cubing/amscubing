"use client";

import type { LucideIcon } from "lucide-react";
import {
  CalendarRange,
  FileText,
  FlaskConical,
  KeyRound,
  Landmark,
  Package,
  Scale,
  Share2,
  UsersRound,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@workspace/ui/lib/utils";

type AdminNavItem = {
  label: string;
  href: Route;
  icon: LucideIcon;
  delegateOnly?: boolean;
};

type AdminNavGroup = { title: string; items: AdminNavItem[] };

const GROUPS: AdminNavGroup[] = [
  {
    title: "Comunidad",
    items: [
      {
        label: "Delegados",
        href: "/admin/delegados",
        icon: UsersRound,
        delegateOnly: true,
      },
      {
        label: "Redes",
        href: "/admin/redes",
        icon: Share2,
        delegateOnly: true,
      },
      {
        label: "Formularios",
        href: "/admin/formularios" as Route,
        icon: FileText,
        delegateOnly: true,
      },
    ],
  },
  {
    title: "Competencias",
    items: [
      {
        label: "Tabuladores",
        href: "/admin/tabuladores" as Route,
        icon: Scale,
        delegateOnly: true,
      },
      {
        label: "Varias competencias",
        href: "/admin/varias-competencias" as Route,
        icon: CalendarRange,
        delegateOnly: true,
      },
    ],
  },
  {
    title: "Recursos",
    items: [
      {
        label: "Equipo",
        href: "/admin/equipo" as Route,
        icon: Package,
        delegateOnly: true,
      },
      {
        label: "Capital",
        href: "/admin/capital" as Route,
        icon: Landmark,
        delegateOnly: true,
      },
    ],
  },
  {
    title: "Accesos",
    items: [
      {
        label: "Permisos",
        href: "/admin/permisos",
        icon: KeyRound,
      },
      {
        label: "Beta",
        href: "/admin/beta" as Route,
        icon: FlaskConical,
        delegateOnly: true,
      },
    ],
  },
];

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AdminNav({ isDelegate }: { isDelegate: boolean }) {
  const pathname = usePathname() ?? "";
  const groups = GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => isDelegate || !item.delegateOnly),
  })).filter((group) => group.items.length > 0);

  return (
    <nav
      aria-label="Secciones del Panel AMS"
      className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4"
    >
      {groups.map((group) => (
        <div key={group.title}>
          <p className="ams-heading mb-2.5 text-xs font-bold uppercase tracking-[0.14em] text-white/50">
            {group.title}
          </p>
          <ul className="grid gap-1.5">
            {group.items.map((item) => {
              const active = isActive(pathname, item.href);
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "ams-heading flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm font-bold transition-colors",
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

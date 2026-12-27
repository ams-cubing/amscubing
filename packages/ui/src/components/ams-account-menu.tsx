"use client";

import { useTransition, type ReactNode } from "react";
import {
  Building2,
  CalendarDays,
  GraduationCap,
  Landmark,
  LayoutDashboard,
  LogOut,
  Newspaper,
  Package,
  ShieldCheck,
  UserRound,
} from "lucide-react";

import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@workspace/ui/components/avatar";
import { useSignInHref } from "@workspace/ui/components/ams-sign-in-link";
import { Button } from "@workspace/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";

export type AmsAccountUser = {
  name: string;
  image?: string | null;
  email?: string | null;
};

export type AmsAccountMenuUrls = {
  webUrl: string;
  calendarUrl: string;
  boardsUrl: string;
  blogUrl: string;
  coursesUrl: string;
  signInHref: string;
};

/** Which AMS organization tools the signed-in user can open. */
export type AmsOrganizationAccess = {
  isDelegate: boolean;
  /** Can open the Panel AMS (`/admin`): delegates and permission managers. */
  canManageAssociation: boolean;
};

export type AmsUnreadByApp = Partial<{
  boards: number;
  calendar: number;
  blog: number;
  courses: number;
  web: number;
}>;

function AppUnreadBadge({ count }: { count?: number }) {
  if (!count || count <= 0) return null;
  const label = count > 99 ? "99+" : String(count);
  return (
    <span className="bg-destructive text-destructive-foreground ml-auto flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[10px] leading-none font-medium">
      {label}
    </span>
  );
}

function getInitials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

function joinUrl(base: string, path = "") {
  const normalized = base.replace(/\/$/, "");
  if (!path || path === "/") return normalized;
  return `${normalized}${path.startsWith("/") ? path : `/${path}`}`;
}

function OrganizationMenuItems({
  access,
  urls,
}: {
  access: AmsOrganizationAccess;
  urls: AmsAccountMenuUrls;
}) {
  return (
    <>
      <DropdownMenuSeparator />
      <DropdownMenuLabel className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
        Organización
      </DropdownMenuLabel>
      <DropdownMenuItem asChild>
        <a href={joinUrl(urls.webUrl, "/admin")}>
          <Building2 />
          Panel AMS
        </a>
      </DropdownMenuItem>
      {access.isDelegate ? (
        <>
          <DropdownMenuItem asChild>
            <a href={joinUrl(urls.calendarUrl, "/panel")}>
              <ShieldCheck />
              Competencias
            </a>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <a href={joinUrl(urls.webUrl, "/admin/equipo")}>
              <Package />
              Equipo
            </a>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <a href={joinUrl(urls.webUrl, "/admin/capital")}>
              <Landmark />
              Capital
            </a>
          </DropdownMenuItem>
        </>
      ) : null}
    </>
  );
}

function HeaderSignInButton({ href }: { href: string }) {
  const resolved = useSignInHref(href);

  return (
    <Button
      asChild
      variant="destructive"
      className="ams-glass shrink-0 border border-white/25 px-3 sm:px-4"
    >
      <a href={resolved}>
        <span className="sm:hidden">Entrar</span>
        <span className="hidden sm:inline">Iniciar sesión</span>
      </a>
    </Button>
  );
}

export function AmsAccountMenu({
  user,
  isPending = false,
  urls,
  showBoardsLink = false,
  unreadByApp,
  onSignOut,
  organizationAccess,
  extraItems,
}: {
  user: AmsAccountUser | null | undefined;
  isPending?: boolean;
  urls: AmsAccountMenuUrls;
  showBoardsLink?: boolean;
  unreadByApp?: AmsUnreadByApp;
  onSignOut?: () => void | Promise<void>;
  organizationAccess?: AmsOrganizationAccess;
  extraItems?: ReactNode;
}) {
  const [signingOut, startTransition] = useTransition();

  if (isPending) {
    return (
      <div
        className="size-10 animate-pulse rounded-full bg-white/15"
        aria-hidden
      />
    );
  }

  if (!user) {
    return <HeaderSignInButton href={urls.signInHref} />;
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Cuenta de ${user.name}`}
          className="inline-flex rounded-full ring-2 ring-white/25 transition hover:ring-ams-orange focus-visible:outline-none focus-visible:ring-ams-orange"
        >
          <Avatar className="size-10 border border-white/20">
            <AvatarImage src={user.image ?? undefined} alt="" />
            <AvatarFallback className="bg-ams-red text-sm font-bold text-white">
              {getInitials(user.name)}
            </AvatarFallback>
          </Avatar>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-64 max-w-[calc(100vw-1rem)]"
      >
        <DropdownMenuLabel className="font-normal">
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="truncate text-sm font-semibold">{user.name}</span>
            {user.email ? (
              <span className="truncate text-xs text-muted-foreground">
                {user.email}
              </span>
            ) : null}
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <a href={joinUrl(urls.webUrl, "/cuenta")}>
            <UserRound />
            Cuenta
          </a>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <a href={urls.calendarUrl}>
            <CalendarDays />
            Calendario
            <AppUnreadBadge count={unreadByApp?.calendar} />
          </a>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <a href={joinUrl(urls.calendarUrl, "/mis-competencias")}>
            <CalendarDays />
            Mis competencias
          </a>
        </DropdownMenuItem>
        {showBoardsLink ? (
          <DropdownMenuItem asChild>
            <a href={urls.boardsUrl}>
              <LayoutDashboard />
              Tableros
              <AppUnreadBadge count={unreadByApp?.boards} />
            </a>
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem asChild>
          <a href={urls.blogUrl}>
            <Newspaper />
            Blog
            <AppUnreadBadge count={unreadByApp?.blog} />
          </a>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <a href={urls.coursesUrl} target="_blank" rel="noopener noreferrer">
            <GraduationCap />
            Cursos
            <AppUnreadBadge count={unreadByApp?.courses} />
          </a>
        </DropdownMenuItem>
        {extraItems}
        {organizationAccess?.canManageAssociation ? (
          <OrganizationMenuItems access={organizationAccess} urls={urls} />
        ) : null}
        {onSignOut ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              disabled={signingOut}
              onClick={() => {
                startTransition(async () => {
                  await onSignOut();
                });
              }}
            >
              <LogOut />
              {signingOut ? "Cerrando..." : "Cerrar sesión"}
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

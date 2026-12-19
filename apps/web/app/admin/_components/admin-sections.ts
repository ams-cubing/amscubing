import type { LucideIcon } from "lucide-react";
import {
  CalendarRange,
  FileText,
  FlaskConical,
  KeyRound,
  Landmark,
  MailWarning,
  Package,
  Scale,
  Share2,
  UsersRound,
} from "lucide-react";
import type { Route } from "next";

export type AdminNavItem = {
  label: string;
  description: string;
  href: Route;
  icon: LucideIcon;
  delegateOnly?: boolean;
};

export type AdminNavGroup = {
  title: string;
  items: AdminNavItem[];
};

const ADMIN_GROUPS: AdminNavGroup[] = [
  {
    title: "Comunidad",
    items: [
      {
        label: "Delegados",
        description:
          "Perfiles públicos, fotos y enlaces oficiales de los delegados WCA.",
        href: "/admin/delegados",
        icon: UsersRound,
        delegateOnly: true,
      },
      {
        label: "Redes",
        description:
          "Conexión y publicación automática en Facebook e Instagram.",
        href: "/admin/redes",
        icon: Share2,
        delegateOnly: true,
      },
      {
        label: "Formularios",
        description:
          "Crea formularios para la comunidad y consulta las respuestas.",
        href: "/admin/formularios" as Route,
        icon: FileText,
        delegateOnly: true,
      },
      {
        label: "Correos fallidos",
        description:
          "Revisa y reintenta correos que fallaron al enviarse por Resend.",
        href: "/admin/correos" as Route,
        icon: MailWarning,
        delegateOnly: true,
      },
    ],
  },
  {
    title: "Competencias",
    items: [
      {
        label: "Tabuladores",
        description:
          "Reglas de experiencia de organizadores y delegados según escala.",
        href: "/admin/tabuladores" as Route,
        icon: Scale,
        delegateOnly: true,
      },
      {
        label: "Varias competencias",
        description:
          "Administra excepciones para organizar múltiples competencias.",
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
        description:
          "Inventario AMS: unidades, guardianes, solicitudes y préstamos.",
        href: "/admin/equipo" as Route,
        icon: Package,
        delegateOnly: true,
      },
      {
        label: "Capital",
        description:
          "Resumen por delegado, liquidaciones, remanentes y egresos AMS.",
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
        description:
          "Asigna roles de administración y edición para Blog y Cursos.",
        href: "/admin/permisos",
        icon: KeyRound,
      },
      {
        label: "Beta",
        description:
          "Activa o desactiva funciones en prueba para usuarios específicos.",
        href: "/admin/beta" as Route,
        icon: FlaskConical,
        delegateOnly: true,
      },
    ],
  },
];

export function getAdminGroups(isDelegate: boolean): AdminNavGroup[] {
  return ADMIN_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => isDelegate || !item.delegateOnly),
  })).filter((group) => group.items.length > 0);
}

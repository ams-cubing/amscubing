import type { Metadata } from "next";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { getCalendarUrl } from "@/lib/urls";
import { OrganizerGuide } from "./organizer-guide";
import "./organizer.css";

export const metadata: Metadata = {
  title: "Organiza una competencia | AMS",
  description:
    "Conoce los primeros pasos para organizar una competencia: comunidad, delegado, sede, presupuesto, operación y cierre.",
  alternates: { canonical: "/organizar" },
};

export default function OrganizePage() {
  return (
    <main className="flex min-h-dvh flex-col">
      <SiteNav />
      <OrganizerGuide calendarUrl={`${getCalendarUrl()}/solicitar-fecha`} />
      <SiteFooter />
    </main>
  );
}

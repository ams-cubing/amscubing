import { Unbounded, Saira, Geist_Mono } from "next/font/google";
import { Suspense } from "react";

import "@workspace/ui/globals.css";
import "@cubing/icons/css";
import "leaflet/dist/leaflet.css";
import { AppProviders } from "@workspace/ui/components/app-providers";
import { PreviewBanner } from "@workspace/ui/components/preview-banner";
import { CalendarAppNavLive } from "@/components/calendar-app-nav-live";
import { AmsGatedAppNav } from "@workspace/ui/components/ams-gated-app-nav";
import { AmsSiteFooter } from "@workspace/ui/components/ams-site-footer";
import { getBlogUrl, getCoursesUrl } from "@workspace/auth/urls";
import { signOutAction } from "@/app/_actions/auth";
import {
  getNotificationInbox,
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/app/_actions/notifications";
import { Toaster } from "sonner";
import {
  getBoardsUrl,
  getCalendarUrl,
  getCrossAppSignInUrl,
  getWebUrl,
} from "@/lib/urls";
import { Analytics } from "@vercel/analytics/next";

const fontSans = Unbounded({
  subsets: ["latin"],
  variable: "--font-sans",
  weight: ["400", "500", "700", "900"],
});

const fontCopy = Saira({
  subsets: ["latin"],
  variable: "--font-copy",
  weight: ["400", "500", "600", "700"],
});

const fontMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
});

export const metadata = {
  title: "Calendario Público - Asociación Mexicana de Speedcubing",
  description:
    "Consulta y gestiona las competencias de speedcubing en México con el calendario público de la Asociación Mexicana de Speedcubing.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "AMS Calendario",
  },
};

function calendarNavUrls() {
  const calendarUrl = getCalendarUrl();
  return {
    webUrl: getWebUrl(),
    calendarUrl,
    boardsUrl: getBoardsUrl(),
    blogUrl: getBlogUrl(),
    coursesUrl: getCoursesUrl(),
    signInHref: getCrossAppSignInUrl(calendarUrl),
  };
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" suppressHydrationWarning>
      <body
        className={`${fontSans.variable} ${fontCopy.variable} ${fontMono.variable} flex min-h-dvh flex-col font-sans antialiased`}
      >
        <AppProviders nuqs>
          <Suspense fallback={null}>
            <PreviewBanner productionHost="calendario.amscubing.org" />
          </Suspense>
          <AmsGatedAppNav
            endpoint="/api/nav-state"
            urls={calendarNavUrls()}
            onSignOut={signOutAction}
            getInbox={getNotificationInbox}
            onMarkRead={markNotificationReadAction}
            onMarkAllRead={markAllNotificationsReadAction}
          />
          <div className="sticky top-0 z-40">
            <CalendarAppNavLive />
          </div>
          <div className="flex flex-1 flex-col">
            <div className="@container/main flex flex-1 flex-col gap-2">
              {children}
            </div>
          </div>
          <AmsSiteFooter
            webUrl={getWebUrl()}
            calendarUrl={getCalendarUrl()}
            blogUrl={getBlogUrl()}
            coursesUrl={getCoursesUrl()}
          />
          <Analytics />
          <Toaster />
        </AppProviders>
      </body>
    </html>
  );
}

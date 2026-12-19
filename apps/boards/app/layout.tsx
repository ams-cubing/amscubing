import { Unbounded, Saira, Geist_Mono } from "next/font/google";
import { Suspense } from "react";
import { Toaster } from "sonner";
import { Analytics } from "@vercel/analytics/next";

import "@cubing/icons/css";
import "@workspace/ui/globals.css";

import { AmsGatedAppNav } from "@workspace/ui/components/ams-gated-app-nav";
import { getBlogUrl, getCoursesUrl } from "@workspace/auth/urls";
import { signOutAction } from "@/app/_actions/auth";
import { AppProviders } from "@workspace/ui/components/app-providers";
import { PreviewBanner } from "@workspace/ui/components/preview-banner";
import {
  getBoardsUrl,
  getCalendarUrl,
  getCrossAppSignInUrl,
  getWebUrl,
} from "@/lib/urls";
import {
  getNotificationInbox,
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/app/_actions/notifications";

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
  title: "Tableros AMS — Asociación Mexicana de Speedcubing",
  description:
    "Tableros de organización de competencias de la Asociación Mexicana de Speedcubing.",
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
    title: "Tableros AMS",
  },
};

function boardsNavUrls() {
  return {
    webUrl: getWebUrl(),
    calendarUrl: getCalendarUrl(),
    boardsUrl: getBoardsUrl(),
    blogUrl: getBlogUrl(),
    coursesUrl: getCoursesUrl(),
    signInHref: getCrossAppSignInUrl(getBoardsUrl()),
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
        className={`${fontSans.variable} ${fontCopy.variable} ${fontMono.variable} font-sans antialiased`}
      >
        <AppProviders nuqs>
          <div className="flex h-svh flex-col overflow-hidden">
            <div className="z-40 shrink-0">
              <Suspense fallback={null}>
                <PreviewBanner productionHost="tablero.amscubing.org" />
              </Suspense>
              <AmsGatedAppNav
                endpoint="/api/nav-state"
                urls={boardsNavUrls()}
                onSignOut={signOutAction}
                getInbox={getNotificationInbox}
                onMarkRead={markNotificationReadAction}
                onMarkAllRead={markAllNotificationsReadAction}
              />
            </div>
            <main className="flex min-h-0 flex-1 flex-col overflow-auto">
              {children}
            </main>
          </div>
          <Analytics />
          <Toaster />
        </AppProviders>
      </body>
    </html>
  );
}

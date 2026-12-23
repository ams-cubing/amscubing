import { Geist_Mono, Saira, Unbounded } from "next/font/google";
import { Suspense } from "react";
import { Toaster } from "sonner";
import { Analytics } from "@vercel/analytics/next";

import "@workspace/ui/globals.css";

import {
  AmsGatedAppNav,
  AmsGatedAppSubnav,
} from "@workspace/ui/components/ams-gated-app-nav";
import { AmsSiteFooter } from "@workspace/ui/components/ams-site-footer";
import { AppProviders } from "@workspace/ui/components/app-providers";
import { PreviewBanner } from "@workspace/ui/components/preview-banner";
import { signOutAction } from "@/app/_actions/auth";
import {
  getNotificationInbox,
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/app/_actions/notifications";
import { signInUrl } from "@/lib/auth";
import {
  getBlogUrl,
  getBoardsUrl,
  getCalendarUrl,
  getCoursesUrl,
  getWebUrl,
} from "@/lib/urls";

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

const description =
  "Aprende, participa y fortalece la comunidad de speedcubing en México.";

export const metadata = {
  metadataBase: new URL(getCoursesUrl()),
  title: { default: "Cursos AMS", template: "%s | Cursos AMS" },
  description,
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
  openGraph: {
    type: "website",
    locale: "es_MX",
    siteName: "Cursos AMS",
    title: "Cursos AMS",
    description,
    images: [{ url: "/icon-512.png", width: 512, height: 512, alt: "AMS" }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Cursos AMS",
  },
};

function navUrls() {
  return {
    webUrl: getWebUrl(),
    calendarUrl: getCalendarUrl(),
    boardsUrl: getBoardsUrl(),
    blogUrl: getBlogUrl(),
    coursesUrl: getCoursesUrl(),
    signInHref: signInUrl(),
  };
}

const publicLinks = [{ label: "Explorar", href: "/" }];

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" suppressHydrationWarning>
      <body
        className={`${fontSans.variable} ${fontCopy.variable} ${fontMono.variable} ams-copy flex min-h-dvh flex-col bg-ams-soft text-base text-ams-navy antialiased`}
      >
        <AppProviders>
          <Suspense fallback={null}>
            <PreviewBanner productionHost="cursos.amscubing.org" />
          </Suspense>
          <AmsGatedAppNav
            active="Cursos"
            endpoint="/api/nav-state"
            urls={navUrls()}
            onSignOut={signOutAction}
            getInbox={getNotificationInbox}
            onMarkRead={markNotificationReadAction}
            onMarkAllRead={markAllNotificationsReadAction}
          />
          <AmsGatedAppSubnav
            endpoint="/api/nav-state"
            title="Cursos AMS"
            label="Navegación de cursos"
            publicLinks={publicLinks}
            signedInLinks={[{ label: "Mi aprendizaje", href: "/mis-cursos" }]}
            staffLinks={[{ label: "Administrar", href: "/admin" }]}
          />
          <main className="flex-1">{children}</main>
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

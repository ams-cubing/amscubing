import type { AmsNavItemLabel } from "@workspace/ui/components/ams-site-nav";
import { AmsSiteNav } from "@workspace/ui/components/ams-site-nav";
import { getBlogUrl } from "@workspace/auth/urls";

import { HeaderNotifications } from "@/components/header-notifications";
import { SiteNavAccount } from "@/components/site-nav-account";
import {
  getBoardsUrl,
  getCalendarUrl,
  getCrossAppSignInUrl,
  getWebUrl,
} from "@/lib/urls";

/**
 * Anonymous-safe shell. Session-dependent parts are client components that
 * read the sign-in hint cookie first, so this render never touches headers().
 */
export function SiteNav({ active = "Inicio" }: { active?: AmsNavItemLabel }) {
  const webUrl = getWebUrl();
  const calendarUrl = getCalendarUrl();
  const boardsUrl = getBoardsUrl();
  const blogUrl = getBlogUrl();
  const signInHref = getCrossAppSignInUrl(webUrl);

  return (
    <>
      <a
        href="#contenido-principal"
        className="absolute left-4 top-4 z-100 -translate-y-[200%] rounded-md bg-ams-navy px-4 py-2 text-sm font-semibold text-white opacity-0 shadow-lg transition focus:translate-y-0 focus:opacity-100 focus:outline-none focus:ring-2 focus:ring-white"
      >
        Saltar al contenido
      </a>
      <AmsSiteNav
        active={active}
        webUrl={webUrl}
        actions={<HeaderNotifications />}
        account={
          <SiteNavAccount
            webUrl={webUrl}
            calendarUrl={calendarUrl}
            boardsUrl={boardsUrl}
            blogUrl={blogUrl}
            signInHref={signInHref}
          />
        }
      />
      <span id="contenido-principal" tabIndex={-1} className="sr-only" />
    </>
  );
}

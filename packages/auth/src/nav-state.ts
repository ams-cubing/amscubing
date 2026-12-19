import { SESSION_HINT_COOKIE, SESSION_HINT_MAX_AGE } from "./session-hint";
import { getAuthCookieDomain } from "./urls";

/**
 * JSON response for a nav-state route. `state` is `null` when there is no
 * session, and the hint cookie is set or cleared to match, so a stale hint
 * stops triggering requests on the next page load.
 */
export function navStateResponse(state: object | null) {
  const domain = getAuthCookieDomain();
  const secure = process.env.NODE_ENV === "production" || Boolean(domain);
  const present = state != null;
  const cookie = [
    `${SESSION_HINT_COOKIE}=${present ? "1" : ""}`,
    "Path=/",
    "SameSite=Lax",
    `Max-Age=${present ? SESSION_HINT_MAX_AGE : 0}`,
    secure ? "Secure" : null,
    domain ? `Domain=${domain}` : null,
  ]
    .filter(Boolean)
    .join("; ");

  return Response.json(
    { state },
    {
      headers: {
        "Cache-Control": "private, no-store",
        "Set-Cookie": cookie,
      },
    },
  );
}

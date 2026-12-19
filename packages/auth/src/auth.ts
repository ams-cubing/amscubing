import { db } from "@workspace/db";
import { and, eq } from "drizzle-orm";
import { account, user } from "@workspace/db/schema";
import { betterAuth } from "better-auth";
import { createAuthMiddleware, isAPIError } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { genericOAuth } from "better-auth/plugins";

import { claimWcaStubUser } from "./claim-wca-stub";
import {
  mergeEarlierUsersIntoWcaStub,
  stubNeedsWcaEmailClaim,
} from "./reconcile-wca-stub";
import { SESSION_HINT_COOKIE, SESSION_HINT_MAX_AGE } from "./session-hint";
import { getAuthBaseUrl, getAuthCookieDomain, getTrustedOrigins } from "./urls";
import { resolveWcaRole } from "./wca-role";
import { sendAuthEmail } from "./mail";
import { WCA_OAUTH_SCOPES } from "./wca-scopes";

interface WCAProfile {
  me: {
    id: number;
    created_at?: string;
    updated_at?: string;
    name: string;
    /** Null when the WCA account has never competed. */
    wca_id: string | null;
    gender?: string;
    country_iso2?: string;
    url?: string;
    delegate_status: string | null;
    avatar?: {
      thumb_url: string;
    };
    email: string;
  };
}

async function syncLinkedWca(linked: {
  providerId: string;
  userId: string;
  accessToken?: string | null;
}) {
  if (linked.providerId !== "wca" || !linked.accessToken) return;
  const response = await fetch(
    "https://www.worldcubeassociation.org/api/v0/me",
    { headers: { Authorization: `Bearer ${linked.accessToken}` } },
  );
  if (!response.ok) throw new Error("No se pudo verificar la identidad WCA");
  const data = (await response.json()) as WCAProfile;
  const [member] = await db
    .select()
    .from(user)
    .where(eq(user.id, linked.userId));
  if (!member) throw new Error("Cuenta AMS no disponible");
  await db
    .update(user)
    .set({
      wcaId: data.me.wca_id || null,
      role: resolveWcaRole({
        delegateStatus: data.me.delegate_status,
        existingRole: member.role,
      }),
      lastLogin: new Date(),
    })
    .where(eq(user.id, member.id));
}

function normalizeAuthEmail(email: string) {
  return email.trim().toLowerCase();
}

/**
 * Shared Better Auth instance for AMS apps (calendar + boards).
 * Uses a common cookie prefix and optional AUTH_COOKIE_DOMAIN so sessions
 * are shared across localhost ports (dev) or amscubing.org subdomains (prod).
 */
export function createAuth() {
  const authBaseUrl = getAuthBaseUrl();
  const cookieDomain = getAuthCookieDomain();
  const isProd = process.env.NODE_ENV === "production";
  const secret =
    process.env.BETTER_AUTH_SECRET ??
    (isProd ? undefined : "dev-secret-change-me-at-least-32-chars");

  return betterAuth({
    baseURL: authBaseUrl,
    secret,
    trustedOrigins: getTrustedOrigins,
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
      requireEmailVerification: false,
      sendResetPassword: async ({ user: member, url }) =>
        sendAuthEmail({
          userId: member.id,
          email: member.email,
          url,
          kind: "reset",
        }),
      revokeSessionsOnPasswordReset: true,
    },
    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: true,
      expiresIn: 3600,
      sendVerificationEmail: async ({ user: member, url }) =>
        sendAuthEmail({
          userId: member.id,
          email: member.email,
          url,
          kind: "verify",
        }),
    },
    account: {
      accountLinking: {
        enabled: true,
        allowDifferentEmails: true,
        trustedProviders: ["wca"],
      },
    },
    // Sessions are read from a signed cookie instead of Postgres for up to
    // `maxAge`. Bump `version` to force every cached session to re-read the DB.
    session: {
      cookieCache: {
        enabled: true,
        maxAge: 2 * 60 * 60,
        strategy: "jwe",
        version: "1",
      },
    },
    rateLimit: {
      enabled: true,
      storage: "database",
      window: 60,
      max: 30,
      customRules: { "/get-session": false },
    },
    hooks: {
      after: createAuthMiddleware(async (ctx) => {
        const setHint = (present: boolean) =>
          ctx.setCookie(SESSION_HINT_COOKIE, present ? "1" : "", {
            path: "/",
            sameSite: "lax",
            secure: isProd || Boolean(cookieDomain),
            domain: cookieDomain,
            httpOnly: false,
            maxAge: present ? SESSION_HINT_MAX_AGE : 0,
          });

        if (ctx.path === "/sign-out") {
          setHint(false);
        } else if (ctx.path === "/get-session") {
          const returned = ctx.context.returned;
          if (!isAPIError(returned) && !returned) setHint(false);
        } else if (ctx.context.newSession) {
          setHint(true);
        }
      }),
    },
    databaseHooks: {
      account: {
        create: {
          after: async (linked) => {
            await syncLinkedWca(linked);
          },
        },
        update: {
          after: async (linked) => {
            await syncLinkedWca(linked);
          },
        },
      },
    },
    advanced: {
      cookiePrefix: "ams",
      ...(cookieDomain
        ? {
            crossSubDomainCookies: {
              enabled: true,
              domain: cookieDomain,
            },
          }
        : {}),
      defaultCookieAttributes: {
        sameSite: "lax",
        secure: isProd || Boolean(cookieDomain),
        path: "/",
        httpOnly: true,
      },
    },
    user: {
      additionalFields: {
        wcaId: {
          type: "string",
          required: false,
          unique: true,
          input: false,
        },
        role: {
          type: ["delegate", "user", "editor"],
          required: true,
          defaultValue: "user",
          input: false,
        },
        regionId: {
          type: "string",
          input: false,
        },
        delegateTitle: {
          type: "string",
          required: false,
          input: false,
        },
        delegateLocation: {
          type: "string",
          required: false,
          input: false,
        },
        lastLogin: {
          type: "date",
          defaultValue: () => new Date(),
        },
      },
    },
    database: drizzleAdapter(db, {
      provider: "pg",
    }),
    plugins: [
      genericOAuth({
        config: [
          {
            providerId: "wca",
            clientId: process.env.WCA_CLIENT_ID || "",
            clientSecret: process.env.WCA_CLIENT_SECRET || "",
            redirectURI: `${authBaseUrl}/api/auth/callback/wca`,
            // Explicit endpoints: Better Auth 1.7 fetches discovery at startup and
            // verifies id_tokens; WCA's /api/v0/me flow does not need that path.
            authorizationUrl:
              "https://www.worldcubeassociation.org/oauth/authorize",
            tokenUrl: "https://www.worldcubeassociation.org/oauth/token",
            userInfoUrl: "https://www.worldcubeassociation.org/api/v0/me",
            // PKCE defaults to on in 1.7; keep it explicit for WCA Doorkeeper.
            pkce: true,
            scopes: [...WCA_OAUTH_SCOPES],
            getUserInfo: async ({ accessToken }) => {
              const response = await fetch(
                "https://www.worldcubeassociation.org/api/v0/me",
                {
                  headers: {
                    Authorization: `Bearer ${accessToken}`,
                  },
                },
              );

              if (!response.ok)
                throw new Error("No se pudo consultar el perfil WCA");
              const data = (await response.json()) as WCAProfile;
              const wcaId = data.me.wca_id || null;
              const nextEmail = normalizeAuthEmail(data.me.email);

              // Prefer a seeded/stub row (matched by WCA ID) so region/title/role
              // survive login. Claim placeholders to the real email so Better Auth
              // finds the user by email and links instead of inserting a duplicate.
              const existing = wcaId
                ? await db.query.user.findFirst({
                    where: eq(user.wcaId, wcaId),
                  })
                : null;

              if (existing) {
                await mergeEarlierUsersIntoWcaStub({
                  stubId: existing.id,
                  stubWcaId: existing.wcaId,
                  wcaAccountId: String(data.me.id),
                  email: nextEmail,
                });
              } else {
                const emailOwner = await db.query.user.findFirst({
                  where: eq(user.email, nextEmail),
                });
                if (
                  emailOwner &&
                  !emailOwner.emailVerified &&
                  !emailOwner.email.includes("@ams.placeholder")
                ) {
                  throw new Error(
                    "Verifica tu correo AMS antes de vincular WCA",
                  );
                }
              }

              const role = resolveWcaRole({
                delegateStatus: data.me.delegate_status,
                existingRole: existing?.role,
              });

              // Claim whenever the stub still needs the real WCA email — even if a
              // password credential was just merged onto it from an earlier signup.
              const needsClaim =
                !!existing &&
                stubNeedsWcaEmailClaim(existing.email, nextEmail);
              const credential = existing
                ? await db.query.account.findFirst({
                    where: and(
                      eq(account.userId, existing.id),
                      eq(account.providerId, "credential"),
                    ),
                  })
                : null;
              const claimed =
                existing && (needsClaim || !credential)
                  ? await claimWcaStubUser(existing, {
                      email: data.me.email,
                      name: data.me.name,
                      image: data.me.avatar?.thumb_url,
                      role,
                      regionId: existing.regionId,
                      delegateTitle: existing.delegateTitle,
                      delegateLocation: existing.delegateLocation,
                    })
                  : null;

              return {
                id: String(data.me.id),
                name: claimed?.name ?? data.me.name,
                email: data.me.email,
                image: claimed?.image ?? data.me.avatar?.thumb_url,
                emailVerified: true,
                wcaId,
                role,
                regionId: claimed?.regionId ?? null,
                delegateTitle: claimed?.delegateTitle ?? null,
                delegateLocation: claimed?.delegateLocation ?? null,
              };
            },
            // Provider identity comes from getUserInfo().id (WCA account id), not
            // from this mapper — Better Auth 1.7 forbids remapping `id` here.
            mapProfileToUser: (profile) => {
              if (!profile.role) {
                throw new Error("Invalid profile: missing role");
              }
              return {
                name: profile.name as string,
                email: profile.email as string,
                image: profile.image as string | undefined,
                emailVerified: true,
                wcaId: (profile.wcaId as string | null | undefined) ?? null,
                role: profile.role as "delegate" | "user" | "editor",
                regionId: profile.regionId as string | null,
                delegateTitle: profile.delegateTitle as string | null,
                delegateLocation: profile.delegateLocation as string | null,
              };
            },
            overrideUserInfo: false,
          },
        ],
      }),
      nextCookies(),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;

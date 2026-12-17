import { withSentryConfig } from "@sentry/nextjs/config";
import { sentryBuildOptions } from "@workspace/server/sentry-build";
import { securityHeaders } from "@workspace/server/security-headers";

/** @type {import('next').NextConfig} */
const nextConfig = {
  cacheComponents: true,
  partialPrefetching: false,
  reactCompiler: true,
  typedRoutes: true,
  transpilePackages: [
    "@workspace/ui",
    "@workspace/db",
    "@workspace/auth",
    "@workspace/server",
    "@workspace/social",
  ],
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders() }];
  },
  serverExternalPackages: ["sharp", "@resvg/resvg-js"],
  outputFileTracingIncludes: {
    "/cursos/*/certificado": [
      "./public/fonts/*.ttf",
      "./public/source/imagotipo-sm.png",
    ],
  },
  images: {
    unoptimized: true,
    remotePatterns: [
      { protocol: "https", hostname: "utfs.io", pathname: "/**" },
      { protocol: "https", hostname: "*.utfs.io", pathname: "/**" },
      { protocol: "https", hostname: "ufs.sh", pathname: "/**" },
      { protocol: "https", hostname: "*.ufs.sh", pathname: "/**" },
      {
        protocol: "https",
        hostname: "amscubing.org",
        pathname: "/wp-content/uploads/**",
      },
    ],
  },
  experimental: {
    authInterrupts: true,
  },
};

export default withSentryConfig(nextConfig, sentryBuildOptions());

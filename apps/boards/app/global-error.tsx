"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

import { AmsStatusPage } from "@workspace/ui/components/ams-status-page";
import { buttonVariants } from "@workspace/ui/components/button";

import "@workspace/ui/globals.css";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="es">
      <body>
        <AmsStatusPage
          code="500"
          title="Algo salió mal"
          description="No pudimos cargar el tablero. Intenta de nuevo en unos segundos."
        >
          <button
            type="button"
            onClick={reset}
            className={buttonVariants({ variant: "default", size: "lg" })}
          >
            Intentar de nuevo
          </button>
        </AmsStatusPage>
      </body>
    </html>
  );
}

"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

import { AmsStatusPage } from "@workspace/ui/components/ams-status-page";
import { Button } from "@workspace/ui/components/button";

import "@workspace/ui/globals.css";
import "./web.css";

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
          description="Ocurrió un error inesperado. Intenta de nuevo; si el problema continúa, escríbenos."
        >
          <Button type="button" variant="default" size="lg" onClick={reset}>
            Intentar de nuevo
          </Button>
        </AmsStatusPage>
      </body>
    </html>
  );
}

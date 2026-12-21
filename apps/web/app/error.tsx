"use client";

import * as Sentry from "@sentry/nextjs";
import Link from "next/link";
import { useEffect } from "react";

import { AmsStatusPage } from "@workspace/ui/components/ams-status-page";
import { Button } from "@workspace/ui/components/button";

export default function ErrorPage({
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
    <AmsStatusPage
      code="500"
      title="Algo salió mal"
      description="Ocurrió un error inesperado. Intenta de nuevo; si el problema continúa, escríbenos."
    >
      <Button type="button" variant="default" size="lg" onClick={reset}>
        Intentar de nuevo
      </Button>
      <Button asChild variant="outline" size="lg">
        <Link href="/">Inicio</Link>
      </Button>
    </AmsStatusPage>
  );
}

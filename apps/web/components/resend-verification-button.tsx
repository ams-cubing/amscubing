"use client";
import { useState } from "react";
import type { ComponentProps } from "react";
import { Button } from "@workspace/ui/components/button";
import { authClient } from "@/lib/auth-client";

export function ResendVerificationButton({
  email,
  callbackPath = "/cuenta",
  variant = "brand",
  className,
}: {
  email?: string;
  callbackPath?: string;
  variant?: ComponentProps<typeof Button>["variant"];
  className?: string;
}) {
  const [status, setStatus] = useState<"idle" | "busy" | "sent" | "error">(
    "idle",
  );

  async function resend() {
    setStatus("busy");
    try {
      const target =
        email ?? (await authClient.getSession()).data?.user.email ?? null;
      if (!target) throw new Error();
      const result = await authClient.sendVerificationEmail({
        email: target,
        callbackURL: `${window.location.origin}${callbackPath}`,
      });
      if (result.error) throw new Error();
      setStatus("sent");
    } catch {
      setStatus("error");
    }
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-3">
      <Button
        type="button"
        variant={variant}
        size="sm"
        disabled={status === "busy" || status === "sent"}
        onClick={() => void resend()}
        className={className}
      >
        {status === "busy" ? "Enviando…" : "Reenviar correo"}
      </Button>
      <span role="status" className="text-sm">
        {status === "sent"
          ? "Listo, revisa tu bandeja de entrada."
          : status === "error"
            ? "No se pudo enviar. Inténtalo más tarde."
            : null}
      </span>
    </span>
  );
}

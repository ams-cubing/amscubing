"use client";
import { useState } from "react";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { authClient } from "@/lib/auth-client";
export function ResetForm({ token }: { token: string }) {
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <form
      className="mt-8 ams-copy"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          const data = new FormData(e.currentTarget);
          const password = String(data.get("password"));
          if (password !== data.get("confirm")) {
            setMessage("Las contraseñas no coinciden.");
            return;
          }
          const result = await authClient.resetPassword({
            token,
            newPassword: password,
          });
          setMessage(
            result.error
              ? "El enlace no es válido o ya expiró."
              : "Contraseña actualizada. Ya puedes iniciar sesión.",
          );
        } catch {
          setMessage("No se pudo completar la solicitud.");
        } finally {
          setBusy(false);
        }
      }}
    >
      <div className="space-y-2">
        <Label htmlFor="reset-password">Nueva contraseña</Label>
        <Input
          id="reset-password"
          required
          minLength={12}
          maxLength={128}
          name="password"
          type="password"
          autoComplete="new-password"
        />
      </div>
      <div className="mt-5 space-y-2">
        <Label htmlFor="reset-confirm">Confirma la contraseña</Label>
        <Input
          id="reset-confirm"
          required
          minLength={12}
          maxLength={128}
          name="confirm"
          type="password"
          autoComplete="new-password"
        />
      </div>
      <Button
        type="submit"
        variant="destructive"
        size="lg"
        className="mt-6"
        disabled={busy || !token}
      >
        Guardar contraseña
      </Button>
      <p role="status" className="mt-4">
        {message}
      </p>
      <a href="/iniciar-sesion" className="underline">
        Iniciar sesión
      </a>
    </form>
  );
}

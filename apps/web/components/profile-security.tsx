"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { WCA_OAUTH_SCOPES } from "@workspace/auth/wca-scopes";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { authClient } from "@/lib/auth-client";
import { resetWcaLinkForReconnect, unlinkWca } from "@/app/cuenta/actions";
export function ProfileSecurity({
  credential,
  linked,
  verified,
}: {
  credential: boolean;
  linked: boolean;
  verified: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [confirmUnlink, setConfirmUnlink] = useState(false);

  async function reconnectWca() {
    setBusy(true);
    setMessage("");
    try {
      // Drop local WCA tokens/links (incl. duplicates) so WCA must re-authorize.
      const reset = await resetWcaLinkForReconnect();
      if (!reset.ok) {
        setMessage(reset.message);
        return;
      }
      const result = await authClient.signIn.social({
        provider: "wca",
        callbackURL: `${window.location.origin}/cuenta`,
        errorCallbackURL: `${window.location.origin}/iniciar-sesion?returnTo=${encodeURIComponent("/cuenta")}`,
        scopes: [...WCA_OAUTH_SCOPES],
      });
      if (result.error) {
        setMessage("No se pudo reconectar WCA. Inténtalo de nuevo.");
      }
    } catch {
      setMessage("No se pudo reconectar WCA. Inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  }
  async function revoke() {
    setBusy(true);
    try {
      const result = await authClient.revokeOtherSessions();
      setMessage(
        result.error
          ? "No se pudieron cerrar las otras sesiones."
          : "Las otras sesiones se cerraron. Esta sesión sigue activa.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function unlink() {
    setBusy(true);
    try {
      const result = await unlinkWca();
      setMessage(result.message);
      if (result.ok) {
        setConfirmUnlink(false);
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }
  async function password(form: FormData) {
    const currentPassword = String(form.get("currentPassword"));
    const newPassword = String(form.get("newPassword"));
    if (newPassword !== form.get("confirmPassword")) {
      setMessage("Las contraseñas nuevas no coinciden.");
      return;
    }
    setBusy(true);
    try {
      const result = await authClient.changePassword({
        currentPassword,
        newPassword,
        revokeOtherSessions: true,
      });
      setMessage(
        result.error
          ? "No se pudo cambiar la contraseña. Revisa tu contraseña actual."
          : "Contraseña actualizada. Se cerraron las otras sesiones.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="ams-copy rounded-3xl border border-black/10 p-6">
      <h2 className="ams-display mb-4 text-3xl">Seguridad</h2>
      <Button
        type="button"
        variant="outline"
        onClick={() => void revoke()}
        disabled={busy}
      >
        Cerrar las otras sesiones
      </Button>
      {credential && (
        <form action={password} className="mt-6 space-y-4">
          <h3 className="font-bold">Cambiar contraseña</h3>
          <div className="space-y-2">
            <Label htmlFor="security-current-password">Contraseña actual</Label>
            <Input
              id="security-current-password"
              type="password"
              name="currentPassword"
              autoComplete="current-password"
              required
              maxLength={128}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="security-new-password">Nueva contraseña</Label>
            <Input
              id="security-new-password"
              type="password"
              name="newPassword"
              autoComplete="new-password"
              required
              minLength={12}
              maxLength={128}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="security-confirm-password">
              Repetir nueva contraseña
            </Label>
            <Input
              id="security-confirm-password"
              type="password"
              name="confirmPassword"
              autoComplete="new-password"
              required
              minLength={12}
              maxLength={128}
            />
          </div>
          <Button type="submit" variant="outline" disabled={busy}>
            Actualizar contraseña
          </Button>
        </form>
      )}
      {linked && (
        <div className="mt-6 space-y-4 border-t border-black/10 pt-5">
          <div>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => void reconnectWca()}
            >
              Volver a conectar WCA
            </Button>
            <p className="mt-2 text-xs leading-5 text-black/60">
              Borra el enlace WCA local y te manda a autorizar de nuevo (hace
              falta para permisos nuevos, p. ej. correos a competidores).
            </p>
          </div>
          {credential && verified ? (
            <>
              {confirmUnlink ? (
                <div className="flex flex-wrap items-center gap-4">
                  <p className="w-full text-sm">
                    Entrarás con tu correo y contraseña AMS. Tus cursos y
                    comentarios se conservarán.
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    className="text-ams-red"
                    disabled={busy}
                    onClick={() => void unlink()}
                  >
                    Confirmar desvinculación
                  </Button>
                  <Button
                    type="button"
                    variant="link"
                    className="px-0 text-foreground underline"
                    onClick={() => setConfirmUnlink(false)}
                  >
                    Cancelar
                  </Button>
                </div>
              ) : (
                <Button
                  type="button"
                  variant="link"
                  className="px-0 text-ams-red underline"
                  onClick={() => setConfirmUnlink(true)}
                >
                  Desvincular cuenta WCA
                </Button>
              )}
            </>
          ) : (
            <p className="text-xs leading-5 text-black/60">
              WCA es tu método de acceso. Para desvincularla necesitas primero
              un correo verificado y una contraseña AMS.
            </p>
          )}
        </div>
      )}
      {message && (
        <p role="status" className="mt-4 text-sm">
          {message}
        </p>
      )}
    </section>
  );
}

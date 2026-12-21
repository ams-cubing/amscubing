"use client";
import { useState } from "react";
import { WCA_OAUTH_SCOPES } from "@workspace/auth/wca-scopes";
import { Button } from "@workspace/ui/components/button";
import { authClient } from "@/lib/auth-client";
export function AccountConnections({
  verified,
  linked,
}: {
  verified: boolean;
  linked: boolean;
}) {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [url, setUrl] = useState<string | null>(null);
  async function verify() {
    setBusy(true);
    setMessage("");
    try {
      const session = await authClient.getSession();
      if (!session.data) return;
      const result = await authClient.sendVerificationEmail({
        email: session.data.user.email,
        callbackURL: `${window.location.origin}/cuenta`,
      });
      if (result.error) throw new Error();
      setMessage("Revisa tu correo para verificar la cuenta.");
      const response = await fetch("/api/cuenta/verificacion-local");
      if (response.ok) {
        const result = await response.json();
        setUrl(result.url);
        if (result.url)
          setMessage(
            "Entorno local: abre el enlace de verificación de tu cuenta.",
          );
      }
    } catch {
      setMessage("No se pudo enviar la verificación. Inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  }
  async function link() {
    setBusy(true);
    setMessage("");
    try {
      const result = await authClient.linkSocial({
        provider: "wca",
        callbackURL: `${window.location.origin}/cuenta`,
        errorCallbackURL: `${window.location.origin}/iniciar-sesion?returnTo=${encodeURIComponent("/cuenta")}`,
        scopes: [...WCA_OAUTH_SCOPES],
      });
      if (result.error) throw new Error();
    } catch {
      setMessage("No se pudo iniciar la vinculación con WCA.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mt-6 rounded-2xl bg-white/10 p-5 ams-copy">
      <h3 className="font-bold">Acceso y vinculaciones</h3>
      <p className="mt-2 text-sm">
        {verified
          ? "Correo verificado"
          : "Tu correo está pendiente de verificación"}{" "}
        ·{" "}
        {linked
          ? "Cuenta WCA vinculada"
          : "Puedes vincular WCA cuando tengas una cuenta"}
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        {!verified && (
          <Button
            type="button"
            variant="secondary"
            disabled={busy}
            onClick={() => void verify()}
          >
            Verificar correo
          </Button>
        )}
        {!linked && (
          <Button
            type="button"
            variant="destructive"
            disabled={busy}
            onClick={() => void link()}
          >
            Vincular cuenta WCA ↗
          </Button>
        )}
        {url && (
          <Button asChild>
            <a href={url}>Abrir verificación local</a>
          </Button>
        )}
      </div>
      {message && (
        <p className="mt-4 text-sm" role="status">
          {message}
        </p>
      )}
    </div>
  );
}

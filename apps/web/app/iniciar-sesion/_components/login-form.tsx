"use client";
import { useState } from "react";
import { Eye, EyeOff, MailCheck } from "lucide-react";
import { WCA_OAUTH_SCOPES } from "@workspace/auth/wca-scopes";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { authClient } from "@/lib/auth-client";
import { ResendVerificationButton } from "@/components/resend-verification-button";

export type LoginMode = "login" | "register" | "reset";

const MIN_PASSWORD_LENGTH = 12;

export function LoginForm({
  callbackURL,
  wcaEnabled,
  initialMode = "login",
}: {
  callbackURL: string;
  wcaEnabled: boolean;
  initialMode?: LoginMode;
}) {
  const [mode, setMode] = useState<LoginMode>(initialMode);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [registeredEmail, setRegisteredEmail] = useState<string | null>(null);

  const errorCallbackURL = () =>
    `${window.location.origin}/iniciar-sesion?returnTo=${encodeURIComponent(callbackURL)}`;

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    const data = new FormData(e.currentTarget);
    const email = String(data.get("email")).trim().toLowerCase();
    try {
      const result =
        mode === "register"
          ? await authClient.signUp.email({
              email,
              password,
              name: String(data.get("name")).trim(),
              callbackURL,
            })
          : mode === "reset"
            ? await authClient.requestPasswordReset({
                email,
                redirectTo: `${window.location.origin}/restablecer-contrasena`,
              })
            : await authClient.signIn.email({ email, password, callbackURL });
      if (result.error) {
        setError(
          mode === "login"
            ? "Correo o contraseña incorrectos."
            : "No se pudo completar la solicitud. Revisa los datos e inténtalo de nuevo.",
        );
        return;
      }
      if (mode === "reset") {
        setMessage(
          "Si existe una cuenta con ese correo, recibirás instrucciones para recuperar el acceso.",
        );
        return;
      }
      if (mode === "register") {
        setRegisteredEmail(email);
        return;
      }
      window.location.assign(callbackURL);
    } catch {
      setError("No se pudo conectar. Inténtalo nuevamente.");
    } finally {
      setBusy(false);
    }
  }
  async function wca() {
    setBusy(true);
    setError("");
    try {
      const result = await authClient.signIn.social({
        provider: "wca",
        callbackURL,
        errorCallbackURL: errorCallbackURL(),
        scopes: [...WCA_OAUTH_SCOPES],
      });
      if (result.error) setError("No se pudo iniciar el acceso con WCA.");
    } catch {
      setError("No se pudo iniciar el acceso con WCA.");
    } finally {
      setBusy(false);
    }
  }
  function switchMode(next: LoginMode) {
    setMode(next);
    setError("");
    setMessage("");
    setPassword("");
  }

  if (registeredEmail) {
    return (
      <div className="rounded-3xl bg-ams-soft p-6 ams-copy sm:p-8" role="status">
        <div className="mb-5 flex size-12 items-center justify-center rounded-full bg-ams-green text-white">
          <MailCheck className="size-6" aria-hidden />
        </div>
        <h2 className="ams-heading text-xl font-bold">
          Revisa tu correo para verificar tu cuenta
        </h2>
        <p className="mt-3 text-ams-navy/75">
          Enviamos un enlace de verificación a{" "}
          <strong className="break-all text-ams-navy">{registeredEmail}</strong>.
          Verificar tu correo te permite comentar en el blog y recuperar tu
          historial de cursos.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-4">
          <Button asChild variant="destructive">
            <a href={callbackURL}>Continuar</a>
          </Button>
          <ResendVerificationButton
            email={registeredEmail}
            variant="outline"
          />
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-3xl bg-ams-soft p-6 ams-copy sm:p-8">
      {wcaEnabled && (
        <>
          <Button
            type="button"
            variant="brand"
            size="lg"
            onClick={() => void wca()}
            disabled={busy}
            className="w-full gap-3"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/source/wca-logo.svg"
              alt=""
              aria-hidden
              width={28}
              height={28}
            />
            Continuar con WCA
          </Button>
          <div className="my-7 flex items-center gap-4 text-sm text-ams-navy/60">
            <span className="h-px flex-1 bg-ams-navy/15" />
            o usa tu correo
            <span className="h-px flex-1 bg-ams-navy/15" />
          </div>
        </>
      )}
      <div className="mb-7 flex flex-wrap gap-3">
        {(["login", "register"] as const).map((v) => (
          <Button
            key={v}
            type="button"
            variant={mode === v ? "brand" : "outline"}
            aria-pressed={mode === v}
            onClick={() => switchMode(v)}
          >
            {v === "login" ? "Iniciar sesión" : "Crear cuenta"}
          </Button>
        ))}
      </div>
      <h2 className="ams-heading text-xl font-bold">
        {mode === "register"
          ? "Únete a la comunidad"
          : mode === "reset"
            ? "Recuperar acceso"
            : "Bienvenido a AMS"}
      </h2>
      {error && (
        <p role="alert" className="mt-4 text-ams-red">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="mt-4 text-ams-green">
          {message}
        </p>
      )}
      <form onSubmit={submit} className="mt-6 space-y-5">
        {mode === "register" && (
          <div className="space-y-2">
            <Label htmlFor="name">Nombre</Label>
            <Input
              id="name"
              name="name"
              autoComplete="name"
              required
              minLength={2}
              maxLength={100}
              className="bg-white"
            />
          </div>
        )}
        <div className="space-y-2">
          <Label htmlFor="email">Correo electrónico</Label>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            maxLength={254}
            className="bg-white"
          />
        </div>
        {mode !== "reset" && (
          <div className="space-y-2">
            <Label htmlFor="password">Contraseña</Label>
            <div className="relative">
              <Input
                id="password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete={
                  mode === "register" ? "new-password" : "current-password"
                }
                minLength={mode === "register" ? MIN_PASSWORD_LENGTH : 1}
                maxLength={128}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-describedby={
                  mode === "register" ? "password-hint" : undefined
                }
                className="bg-white pr-12"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={
                  showPassword ? "Ocultar contraseña" : "Mostrar contraseña"
                }
                aria-pressed={showPassword}
                className="absolute top-1/2 right-1 size-8 -translate-y-1/2 text-ams-navy/60 hover:text-ams-navy"
              >
                {showPassword ? (
                  <EyeOff className="size-5" aria-hidden />
                ) : (
                  <Eye className="size-5" aria-hidden />
                )}
              </Button>
            </div>
            {mode === "register" && (
              <span
                id="password-hint"
                aria-live="polite"
                className={`block text-sm ${password.length >= MIN_PASSWORD_LENGTH ? "text-ams-green" : "text-ams-navy/65"}`}
              >
                {Math.min(password.length, MIN_PASSWORD_LENGTH)}/
                {MIN_PASSWORD_LENGTH} caracteres mínimos
                {password.length >= MIN_PASSWORD_LENGTH ? " ✓" : ""}
              </span>
            )}
          </div>
        )}
        <Button
          type="submit"
          variant="destructive"
          size="lg"
          disabled={busy}
          className="w-full"
        >
          {busy
            ? "Procesando…"
            : mode === "register"
              ? "Crear cuenta AMS"
              : mode === "reset"
                ? "Enviar instrucciones"
                : "Entrar con correo"}
        </Button>
      </form>
      {mode === "login" && (
        <Button
          type="button"
          variant="link"
          className="mt-5 px-0 font-normal text-ams-navy underline"
          onClick={() => switchMode("reset")}
        >
          Olvidé mi contraseña
        </Button>
      )}
      {mode === "reset" && (
        <Button
          type="button"
          variant="link"
          className="mt-5 px-0 font-normal text-ams-navy underline"
          onClick={() => switchMode("login")}
        >
          Volver al inicio de sesión
        </Button>
      )}
      <p className="mt-6 text-sm text-ams-navy/65">
        Verifica tu correo para comentar y recuperar el historial de tus cursos
        anteriores. Tener un WCA ID no es requisito para crear una cuenta AMS.
      </p>
    </div>
  );
}

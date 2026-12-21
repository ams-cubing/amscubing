"use client";
import { useActionState, useState } from "react";
import { saveProfile, setPermission } from "@/app/cuenta/actions";
import { roleLabel } from "@workspace/auth/permissions";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select";
import { Textarea } from "@workspace/ui/components/textarea";
const initial = { ok: false, message: "" };
const fieldClass = "space-y-2";
const labelClass = "font-bold";
export function ProfileForm({
  name,
  email,
  city,
  biography,
}: {
  name: string;
  email: string;
  city: string;
  biography: string;
}) {
  const [state, action, pending] = useActionState(saveProfile, initial);
  return (
    <form action={action} className="ams-copy space-y-5">
      <div className={fieldClass}>
        <Label htmlFor="profile-name" className={labelClass}>
          Nombre para mostrar
        </Label>
        <Input
          id="profile-name"
          name="name"
          autoComplete="name"
          defaultValue={name}
          required
          minLength={2}
          maxLength={120}
        />
      </div>
      <div className={fieldClass}>
        <Label htmlFor="profile-email" className={labelClass}>
          Correo de acceso
        </Label>
        <Input
          id="profile-email"
          value={email}
          readOnly
          type="email"
          className="bg-ams-soft"
        />
        <p className="text-xs text-black/60">
          Este correo identifica tu cuenta y se utiliza para verificarla y
          recuperar el acceso.
        </p>
      </div>
      <div className={fieldClass}>
        <Label htmlFor="profile-city" className={labelClass}>
          Ciudad
        </Label>
        <Input
          id="profile-city"
          name="city"
          autoComplete="address-level2"
          defaultValue={city}
          maxLength={120}
        />
      </div>
      <div className={fieldClass}>
        <Label htmlFor="profile-biography" className={labelClass}>
          Sobre ti
        </Label>
        <Textarea
          id="profile-biography"
          name="biography"
          defaultValue={biography}
          maxLength={1000}
          rows={4}
        />
      </div>
      <p className="text-xs text-black/60">
        Tu ciudad y presentación se conservan en tu perfil privado. El nombre
        aparece en tus comentarios y publicaciones nuevas.
      </p>
      <Button type="submit" variant="destructive" disabled={pending}>
        {pending ? "Guardando…" : "Guardar datos"}
      </Button>
      {state.message && (
        <p
          role={state.ok ? "status" : "alert"}
          className={state.ok ? "text-ams-green" : "text-ams-red"}
        >
          {state.message}
        </p>
      )}
    </form>
  );
}
export function PermissionForm({ scopes }: { scopes: ("blog" | "courses")[] }) {
  const [state, action, pending] = useActionState(setPermission, initial);
  const [scope, setScope] = useState(scopes[0] ?? "blog");
  return (
    <form action={action} className="ams-copy grid gap-4 md:grid-cols-2">
      <div className={fieldClass}>
        <Label htmlFor="permission-email" className={labelClass}>
          Correo de la persona
        </Label>
        <Input
          id="permission-email"
          name="email"
          type="email"
          required
          maxLength={254}
          placeholder="persona@ejemplo.com"
        />
      </div>
      <div className={fieldClass}>
        <Label htmlFor="permission-scope" className={labelClass}>
          Aplicación
        </Label>
        <Select
          name="scope"
          value={scope}
          onValueChange={(value) => setScope(value as "blog" | "courses")}
        >
          <SelectTrigger id="permission-scope" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {scopes.map((scope) => (
              <SelectItem key={scope} value={scope}>
                {scope === "blog" ? "Blog" : "Cursos"}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className={fieldClass}>
        <Label htmlFor="permission-role" className={labelClass}>
          Permiso
        </Label>
        <Select key={scope} name="role" defaultValue="none">
          <SelectTrigger id="permission-role" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">Retirar permiso de gestión</SelectItem>
            <SelectItem value="administrator">Administrador</SelectItem>
            <SelectItem value="developer">Desarrollador</SelectItem>
            {scope === "blog" ? (
              <SelectItem value="editor">Editor (Blog)</SelectItem>
            ) : (
              <SelectItem value="instructor">Instructor (Cursos)</SelectItem>
            )}
          </SelectContent>
        </Select>
      </div>
      <div className="flex items-end">
        <Button type="submit" variant="destructive" disabled={pending}>
          {pending ? "Actualizando…" : "Actualizar permiso"}
        </Button>
      </div>
      <p className="text-xs leading-5 text-black/60 md:col-span-2">
        La persona debe verificar su correo. Cada aplicación tiene permisos
        independientes. Los cambios quedan registrados; tus propios permisos
        debe modificarlos otra persona autorizada.
      </p>
      {state.message && (
        <p
          role={state.ok ? "status" : "alert"}
          className={`md:col-span-2 ${state.ok ? "text-ams-green" : "text-ams-red"}`}
        >
          {state.message}
        </p>
      )}
    </form>
  );
}
export function PermissionBadge({ role }: { role?: string | null }) {
  return (
    <span className="inline-flex rounded-full bg-ams-navy px-3 py-1 text-xs font-bold text-white">
      {roleLabel(role)}
    </span>
  );
}

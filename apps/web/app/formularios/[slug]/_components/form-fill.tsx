"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";

import type { FormAnswers, FormField, FormFileAnswer } from "@workspace/db/forms";
import { ActionForm } from "@workspace/ui/components/action-form";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { Textarea } from "@workspace/ui/components/textarea";

import { useUploadThing } from "@/lib/uploadthing-client";

import { submitPublicFormAction } from "../actions";

export function FormFill({
  slug,
  fields,
}: {
  slug: string;
  fields: FormField[];
}) {
  const [answers, setAnswers] = useState<FormAnswers>({});
  const [submitted, setSubmitted] = useState(false);
  const { startUpload, isUploading } = useUploadThing("formFile", {
    onUploadError(error) {
      toast.error(error.message || "No se pudo subir el archivo.");
    },
  });

  const payload = useMemo(() => JSON.stringify(answers), [answers]);

  if (submitted) {
    return (
      <div className="rounded-5.5 border border-black/10 bg-white p-6 md:p-8">
        <h2 className="ams-display text-2xl text-ams-navy">Respuesta enviada</h2>
        <p className="ams-copy mt-2 text-sm text-black/65">
          Gracias. Tu respuesta quedó registrada.
        </p>
      </div>
    );
  }

  return (
    <ActionForm
      action={submitPublicFormAction}
      className="space-y-6 rounded-5.5 border border-black/10 bg-white p-6 md:p-8"
      onSuccess={() => setSubmitted(true)}
    >
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="answers" value={payload} />

      {fields.map((field) => (
        <div key={field.id} className="space-y-2">
          <Label>
            {field.label}
            {field.required ? " *" : ""}
          </Label>
          {field.helpText ? (
            <p className="text-xs text-black/55">{field.helpText}</p>
          ) : null}
          <FieldControl
            field={field}
            value={answers[field.id]}
            disabled={isUploading}
            onChange={(value) =>
              setAnswers((prev) => ({ ...prev, [field.id]: value }))
            }
            onUpload={async (file) => {
              const uploaded = await startUpload([file]);
              const first = uploaded?.[0];
              if (!file || !first) return;
              const serverData = first.serverData as
                | { url?: string; key?: string; name?: string }
                | undefined;
              const answer: FormFileAnswer = {
                key: serverData?.key ?? first.key,
                url: serverData?.url ?? first.ufsUrl ?? first.url,
                name: serverData?.name ?? first.name,
              };
              setAnswers((prev) => ({ ...prev, [field.id]: answer }));
            }}
          />
        </div>
      ))}

      <Button type="submit" disabled={isUploading}>
        Enviar
      </Button>
    </ActionForm>
  );
}

function FieldControl({
  field,
  value,
  disabled,
  onChange,
  onUpload,
}: {
  field: FormField;
  value: FormAnswers[string] | undefined;
  disabled?: boolean;
  onChange: (value: FormAnswers[string]) => void;
  onUpload: (file: File) => Promise<void>;
}) {
  switch (field.type) {
    case "short_text":
    case "email":
      return (
        <Input
          type={field.type === "email" ? "email" : "text"}
          value={typeof value === "string" ? value : ""}
          required={field.required}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
        />
      );
    case "long_text":
      return (
        <Textarea
          value={typeof value === "string" ? value : ""}
          required={field.required}
          disabled={disabled}
          rows={5}
          onChange={(e) => onChange(e.target.value)}
        />
      );
    case "checkbox":
      return (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={value === true}
            required={field.required}
            disabled={disabled}
            onChange={(e) => onChange(e.target.checked)}
          />
          Acepto
        </label>
      );
    case "single_choice":
      return (
        <div className="space-y-2">
          {(field.options ?? []).map((option) => (
            <label key={option.id} className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name={field.id}
                value={option.id}
                checked={value === option.id}
                required={field.required}
                disabled={disabled}
                onChange={() => onChange(option.id)}
              />
              {option.label}
            </label>
          ))}
        </div>
      );
    case "multi_choice": {
      const selected = Array.isArray(value) ? value : [];
      return (
        <div className="space-y-2">
          {(field.options ?? []).map((option) => {
            const checked = selected.includes(option.id);
            return (
              <label
                key={option.id}
                className="flex items-center gap-2 text-sm"
              >
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={disabled}
                  onChange={(e) => {
                    if (e.target.checked) {
                      onChange([...selected, option.id]);
                    } else {
                      onChange(selected.filter((id) => id !== option.id));
                    }
                  }}
                />
                {option.label}
              </label>
            );
          })}
        </div>
      );
    }
    case "file": {
      const file = value && typeof value === "object" && "url" in value
        ? value
        : null;
      return (
        <div className="space-y-2">
          <Input
            type="file"
            accept="image/*,application/pdf"
            required={field.required && !file}
            disabled={disabled}
            onChange={(e) => {
              const next = e.target.files?.[0];
              if (next) void onUpload(next);
            }}
          />
          {file ? (
            <p className="text-xs text-black/55">
              Archivo: {file.name}
            </p>
          ) : null}
        </div>
      );
    }
    default:
      return null;
  }
}

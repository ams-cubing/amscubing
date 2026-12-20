"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";

import {
  getVisibleFieldIds,
  isFormFileAnswer,
  isFormOtherAnswer,
  type FormAnswers,
  type FormField,
  type FormFileAnswer,
  type FormMatrixAnswer,
} from "@workspace/db/forms";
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
  competitionId = null,
}: {
  slug: string;
  fields: FormField[];
  competitionId?: number | null;
}) {
  const [answers, setAnswers] = useState<FormAnswers>({});
  const [submitted, setSubmitted] = useState(false);
  const { startUpload, isUploading } = useUploadThing("formFile", {
    onUploadError(error) {
      toast.error(error.message || "No se pudo subir el archivo.");
    },
  });

  const visibleIds = useMemo(
    () => getVisibleFieldIds(fields, answers),
    [fields, answers],
  );
  const visibleFields = useMemo(
    () => fields.filter((field) => visibleIds.has(field.id)),
    [fields, visibleIds],
  );

  const payload = useMemo(() => JSON.stringify(answers), [answers]);

  if (submitted) {
    return (
      <div className="rounded-5.5 border border-black/10 bg-white p-6 md:p-8">
        <h2 className="ams-display text-2xl text-ams-navy">
          Respuesta enviada
        </h2>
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
      {competitionId != null ? (
        <input type="hidden" name="competitionId" value={String(competitionId)} />
      ) : null}
      <input type="hidden" name="answers" value={payload} />

      {visibleFields.map((field) => {
        if (field.type === "section") {
          return (
            <div
              key={field.id}
              className="border-t border-black/10 pt-6 first:border-t-0 first:pt-0"
            >
              <h2 className="ams-display text-xl text-ams-navy">
                {field.label}
              </h2>
              {field.helpText ? (
                <p className="ams-copy mt-1.5 whitespace-pre-wrap text-sm text-black/65">
                  {field.helpText}
                </p>
              ) : null}
            </div>
          );
        }

        return (
          <div key={field.id} className="space-y-2">
            <Label className="text-sm font-semibold text-ams-navy">
              {field.label}
              {field.required ? (
                <span className="ml-1 text-red-600">*</span>
              ) : null}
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
        );
      })}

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
          rows={4}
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
    case "single_choice": {
      const otherSelected = isFormOtherAnswer(value);
      return (
        <div className="space-y-2">
          {(field.options ?? []).map((option) => (
            <label key={option.id} className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name={field.id}
                value={option.id}
                checked={value === option.id}
                required={field.required && !otherSelected}
                disabled={disabled}
                onChange={() => onChange(option.id)}
              />
              {option.label}
            </label>
          ))}
          {field.allowOther ? (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name={field.id}
                  value="__other__"
                  checked={otherSelected}
                  required={field.required && !otherSelected}
                  disabled={disabled}
                  onChange={() =>
                    onChange({ other: otherSelected ? value.other : "" })
                  }
                />
                Otros:
              </label>
              <Input
                type="text"
                value={otherSelected ? value.other : ""}
                placeholder="Especificar"
                required={field.required && otherSelected}
                disabled={disabled || !otherSelected}
                className="max-w-sm flex-1"
                onFocus={() => {
                  if (!otherSelected) onChange({ other: "" });
                }}
                onChange={(e) => onChange({ other: e.target.value })}
              />
            </div>
          ) : null}
        </div>
      );
    }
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
    case "scale": {
      const min = field.min ?? 1;
      const max = field.max ?? 5;
      const steps: number[] = [];
      for (let n = min; n <= max; n += 1) steps.push(n);
      return (
        <div className="flex flex-wrap items-center gap-4 rounded-2xl bg-ams-soft/60 px-4 py-3">
          {field.minLabel ? (
            <span className="text-xs font-medium text-black/65">
              {field.minLabel}
            </span>
          ) : null}
          <div className="flex flex-1 items-center justify-around gap-2">
            {steps.map((step) => (
              <label
                key={step}
                className="flex cursor-pointer flex-col items-center gap-1.5 text-sm"
              >
                <span className="text-xs font-semibold text-ams-navy">
                  {step}
                </span>
                <input
                  type="radio"
                  name={field.id}
                  value={String(step)}
                  checked={value === step}
                  required={field.required}
                  disabled={disabled}
                  onChange={() => onChange(step)}
                />
              </label>
            ))}
          </div>
          {field.maxLabel ? (
            <span className="text-xs font-medium text-black/65">
              {field.maxLabel}
            </span>
          ) : null}
        </div>
      );
    }
    case "matrix": {
      const rows = field.rows ?? [];
      const columns = field.columns ?? [];
      const current: FormMatrixAnswer =
        value &&
        typeof value === "object" &&
        !Array.isArray(value) &&
        !isFormOtherAnswer(value) &&
        !isFormFileAnswer(value)
          ? (value as FormMatrixAnswer)
          : {};

      const setRow = (rowId: string, colId: string) => {
        onChange({ ...current, [rowId]: colId });
      };

      return (
        <div className="overflow-x-auto rounded-2xl border border-black/10">
          <table className="w-full min-w-[520px] border-collapse text-sm">
            <thead>
              <tr className="bg-ams-soft/70 text-xs font-semibold text-ams-navy">
                <th className="p-3 text-left" />
                {columns.map((col) => (
                  <th key={col.id} className="p-3 text-center">
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-black/10">
              {rows.map((row) => (
                <tr key={row.id} className="bg-white">
                  <td className="p-3 text-black/80">{row.label}</td>
                  {columns.map((col) => (
                    <td key={col.id} className="p-3 text-center">
                      <input
                        type="radio"
                        name={`${field.id}__${row.id}`}
                        aria-label={`${row.label} - ${col.label}`}
                        value={col.id}
                        checked={current[row.id] === col.id}
                        required={field.required}
                        disabled={disabled}
                        onChange={() => setRow(row.id, col.id)}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
    case "file": {
      const file = isFormFileAnswer(value) ? value : null;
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
            <p className="text-xs text-black/55">Archivo: {file.name}</p>
          ) : null}
        </div>
      );
    }
    default:
      return null;
  }
}

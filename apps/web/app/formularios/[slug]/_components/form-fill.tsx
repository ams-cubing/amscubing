"use client";

import { useMemo, useRef, useState } from "react";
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
import { AmsFileUpload } from "@workspace/ui/components/ams-file-upload";
import { Button } from "@workspace/ui/components/button";
import { Checkbox } from "@workspace/ui/components/checkbox";
import {
  CheckboxGroup,
  CheckboxGroupItem,
  CheckboxGroupList,
} from "@workspace/ui/components/checkbox-group";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import {
  RadioGroup,
  RadioGroupItem,
} from "@workspace/ui/components/radio-group";
import { Textarea } from "@workspace/ui/components/textarea";

import { useUploadThing } from "@/lib/uploadthing-client";

import { submitPublicFormAction } from "../actions";

const OTHER_OPTION_VALUE = "__other__";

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
  const uploadProgress = useRef<((progress: number) => void) | null>(null);
  const { startUpload, isUploading } = useUploadThing("formFile", {
    onUploadProgress(progress) {
      uploadProgress.current?.(progress);
    },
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
        <input
          type="hidden"
          name="competitionId"
          value={String(competitionId)}
        />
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
              onUpload={async (file, onProgress) => {
                uploadProgress.current = onProgress;
                const uploaded = await startUpload([file]).finally(() => {
                  uploadProgress.current = null;
                });
                const first = uploaded?.[0];
                if (!first) throw new Error("No se pudo subir el archivo.");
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
  onUpload: (
    file: File,
    onProgress: (progress: number) => void,
  ) => Promise<void>;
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
        <div className="flex items-center gap-2">
          <Checkbox
            id={`${field.id}-accept`}
            checked={value === true}
            required={field.required}
            disabled={disabled}
            onCheckedChange={(checked) => onChange(checked === true)}
          />
          <Label htmlFor={`${field.id}-accept`} className="font-normal">
            Acepto
          </Label>
        </div>
      );
    case "single_choice": {
      const otherSelected = isFormOtherAnswer(value);
      const selectedValue = otherSelected
        ? OTHER_OPTION_VALUE
        : typeof value === "string"
          ? value
          : "";
      return (
        <RadioGroup
          value={selectedValue}
          required={field.required}
          disabled={disabled}
          className="gap-2"
          onValueChange={(next) => {
            if (next === OTHER_OPTION_VALUE) {
              onChange({ other: otherSelected ? value.other : "" });
            } else {
              onChange(next);
            }
          }}
        >
          {(field.options ?? []).map((option) => (
            <div key={option.id} className="flex items-center gap-2">
              <RadioGroupItem
                id={`${field.id}-${option.id}`}
                value={option.id}
              />
              <Label
                htmlFor={`${field.id}-${option.id}`}
                className="font-normal leading-snug"
              >
                {option.label}
              </Label>
            </div>
          ))}
          {field.allowOther ? (
            <div className="flex flex-wrap items-center gap-2">
              <RadioGroupItem
                id={`${field.id}-${OTHER_OPTION_VALUE}`}
                value={OTHER_OPTION_VALUE}
              />
              <Label
                htmlFor={`${field.id}-${OTHER_OPTION_VALUE}`}
                className="font-normal"
              >
                Otros:
              </Label>
              <Input
                type="text"
                aria-label={`${field.label}: otros`}
                value={otherSelected ? value.other : ""}
                placeholder="Especificar"
                required={field.required && otherSelected}
                disabled={disabled}
                className="max-w-sm flex-1"
                onFocus={() => {
                  if (!otherSelected) onChange({ other: "" });
                }}
                onChange={(e) => onChange({ other: e.target.value })}
              />
            </div>
          ) : null}
        </RadioGroup>
      );
    }
    case "multi_choice": {
      const selected = Array.isArray(value) ? value : [];
      return (
        <CheckboxGroup
          value={selected}
          onValueChange={onChange}
          disabled={disabled}
          aria-label={field.label}
        >
          <CheckboxGroupList className="gap-2">
            {(field.options ?? []).map((option) => (
              <CheckboxGroupItem key={option.id} value={option.id}>
                {option.label}
              </CheckboxGroupItem>
            ))}
          </CheckboxGroupList>
        </CheckboxGroup>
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
          <RadioGroup
            value={typeof value === "number" ? String(value) : ""}
            required={field.required}
            disabled={disabled}
            aria-label={field.label}
            className="flex flex-1 items-center justify-around gap-2"
            onValueChange={(next) => onChange(Number(next))}
          >
            {steps.map((step) => (
              <div key={step} className="flex flex-col items-center gap-1.5">
                <Label
                  htmlFor={`${field.id}-${step}`}
                  className="text-xs font-semibold text-ams-navy"
                >
                  {step}
                </Label>
                <RadioGroupItem
                  id={`${field.id}-${step}`}
                  value={String(step)}
                />
              </div>
            ))}
          </RadioGroup>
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
                <RadioGroup
                  key={row.id}
                  asChild
                  value={current[row.id] ?? ""}
                  required={field.required}
                  disabled={disabled}
                  aria-label={row.label}
                  className="table-row bg-white"
                  onValueChange={(colId) =>
                    onChange({ ...current, [row.id]: colId })
                  }
                >
                  <tr>
                    <td className="p-3 text-black/80">{row.label}</td>
                    {columns.map((col) => (
                      <td key={col.id} className="p-3 text-center">
                        <RadioGroupItem
                          value={col.id}
                          aria-label={`${row.label} - ${col.label}`}
                          className="mx-auto"
                        />
                      </td>
                    ))}
                  </tr>
                </RadioGroup>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
    case "file":
      return (
        <FileFieldControl
          value={isFormFileAnswer(value) ? value : null}
          disabled={disabled}
          onChange={onChange}
          onUpload={onUpload}
        />
      );
    default:
      return null;
  }
}

function FileFieldControl({
  value,
  disabled,
  onChange,
  onUpload,
}: {
  value: FormFileAnswer | null;
  disabled?: boolean;
  onChange: (value: FormAnswers[string]) => void;
  onUpload: (
    file: File,
    onProgress: (progress: number) => void,
  ) => Promise<void>;
}) {
  const [files, setFiles] = useState<File[]>([]);
  return (
    <div className="space-y-2">
      <AmsFileUpload
        value={files}
        onValueChange={(next) => {
          setFiles(next);
          if (next.length === 0) onChange(null);
        }}
        accept="image/*,application/pdf"
        maxSize={8 * 1024 * 1024}
        disabled={disabled}
        hint="Imagen o PDF, hasta 8 MB"
        onFileReject={(_, message) => toast.error(message)}
        onUpload={async (selected, { onProgress, onSuccess, onError }) => {
          const file = selected[0];
          if (!file) return;
          try {
            await onUpload(file, (progress) => onProgress(file, progress));
            onSuccess(file);
          } catch (error) {
            onError(
              file,
              error instanceof Error
                ? error
                : new Error("No se pudo subir el archivo."),
            );
          }
        }}
      />
      {value && files.length === 0 ? (
        <p className="text-xs text-black/55">Archivo: {value.name}</p>
      ) : null}
    </div>
  );
}

"use client";

import { Plus, Trash2 } from "lucide-react";
import { useId, useState } from "react";

import {
  FORM_FIELD_TYPES,
  type FormField,
  type FormFieldType,
} from "@workspace/db/forms";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { Textarea } from "@workspace/ui/components/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select";

const FIELD_TYPE_LABELS: Record<FormFieldType, string> = {
  short_text: "Texto corto",
  long_text: "Texto largo",
  email: "Correo",
  single_choice: "Opción única",
  multi_choice: "Varias opciones",
  checkbox: "Casilla (acepto)",
  file: "Archivo",
};

function newFieldId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `field_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

function emptyField(type: FormFieldType = "short_text"): FormField {
  const field: FormField = {
    id: newFieldId(),
    type,
    label: "",
    required: true,
  };
  if (type === "single_choice" || type === "multi_choice") {
    field.options = [
      { id: newFieldId(), label: "Opción 1" },
      { id: newFieldId(), label: "Opción 2" },
    ];
  }
  return field;
}

export function FieldEditor({
  name,
  initialFields,
}: {
  name: string;
  initialFields: FormField[];
}) {
  const [fields, setFields] = useState<FormField[]>(initialFields);
  const baseId = useId();

  function updateField(index: number, patch: Partial<FormField>) {
    setFields((prev) =>
      prev.map((field, i) => {
        if (i !== index) return field;
        const next = { ...field, ...patch };
        const needsOptions =
          next.type === "single_choice" || next.type === "multi_choice";
        if (needsOptions && (!next.options || next.options.length === 0)) {
          next.options = [
            { id: newFieldId(), label: "Opción 1" },
            { id: newFieldId(), label: "Opción 2" },
          ];
        }
        if (!needsOptions) delete next.options;
        return next;
      }),
    );
  }

  return (
    <div className="space-y-4">
      <input type="hidden" name={name} value={JSON.stringify(fields)} />
      {fields.length === 0 ? (
        <p className="ams-copy text-sm text-black/55">
          Aún no hay campos. Agrega el primero.
        </p>
      ) : null}
      <ul className="space-y-4">
        {fields.map((field, index) => (
          <li
            key={field.id}
            className="space-y-3 rounded-2xl border border-black/10 bg-white p-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <p className="ams-heading text-sm font-bold text-ams-navy">
                Campo {index + 1}
              </p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  setFields((prev) => prev.filter((_, i) => i !== index))
                }
              >
                <Trash2 className="size-4" />
                Quitar
              </Button>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor={`${baseId}-label-${field.id}`}>Etiqueta</Label>
                <Input
                  id={`${baseId}-label-${field.id}`}
                  value={field.label}
                  onChange={(e) =>
                    updateField(index, { label: e.target.value })
                  }
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={`${baseId}-type-${field.id}`}>Tipo</Label>
                <Select
                  value={field.type}
                  onValueChange={(value) =>
                    updateField(index, { type: value as FormFieldType })
                  }
                >
                  <SelectTrigger
                    id={`${baseId}-type-${field.id}`}
                    className="w-full"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {FORM_FIELD_TYPES.map((type) => (
                      <SelectItem key={type} value={type}>
                        {FIELD_TYPE_LABELS[type]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${baseId}-help-${field.id}`}>
                Texto de ayuda (opcional)
              </Label>
              <Textarea
                id={`${baseId}-help-${field.id}`}
                value={field.helpText ?? ""}
                onChange={(e) =>
                  updateField(index, {
                    helpText: e.target.value || undefined,
                  })
                }
                rows={2}
              />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={field.required}
                onChange={(e) =>
                  updateField(index, { required: e.target.checked })
                }
              />
              Obligatorio
            </label>
            {(field.type === "single_choice" ||
              field.type === "multi_choice") && (
              <div className="space-y-2 rounded-xl bg-ams-soft/60 p-3">
                <p className="ams-heading text-xs font-bold uppercase tracking-wide text-ams-navy">
                  Opciones
                </p>
                {(field.options ?? []).map((option, optionIndex) => (
                  <div key={option.id} className="flex gap-2">
                    <Input
                      value={option.label}
                      onChange={(e) => {
                        const options = [...(field.options ?? [])];
                        options[optionIndex] = {
                          ...option,
                          label: e.target.value,
                        };
                        updateField(index, { options });
                      }}
                      required
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        const options = (field.options ?? []).filter(
                          (_, i) => i !== optionIndex,
                        );
                        updateField(index, { options });
                      }}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                ))}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    updateField(index, {
                      options: [
                        ...(field.options ?? []),
                        {
                          id: newFieldId(),
                          label: `Opción ${(field.options?.length ?? 0) + 1}`,
                        },
                      ],
                    })
                  }
                >
                  <Plus className="size-4" />
                  Opción
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
      <Button
        type="button"
        variant="outline"
        onClick={() => setFields((prev) => [...prev, emptyField()])}
      >
        <Plus className="size-4" />
        Agregar campo
      </Button>
    </div>
  );
}

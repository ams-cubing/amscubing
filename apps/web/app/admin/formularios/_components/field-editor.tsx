"use client";

import { GripVertical, Plus, Trash2 } from "lucide-react";
import { useId, useState } from "react";

import {
  FORM_FIELD_TYPES,
  type FormField,
  type FormFieldType,
} from "@workspace/db/forms";
import { Button } from "@workspace/ui/components/button";
import { Checkbox } from "@workspace/ui/components/checkbox";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import {
  Sortable,
  SortableContent,
  SortableItem,
  SortableItemHandle,
} from "@workspace/ui/components/sortable";
import { Textarea } from "@workspace/ui/components/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select";

const FIELD_TYPE_LABELS: Record<FormFieldType, string> = {
  section: "Sección",
  short_text: "Texto corto",
  long_text: "Texto largo",
  email: "Correo",
  single_choice: "Opción única",
  multi_choice: "Varias opciones",
  checkbox: "Casilla (acepto)",
  scale: "Escala lineal",
  matrix: "Matriz (Likert)",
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
    required: type !== "section",
  };
  if (type === "single_choice" || type === "multi_choice") {
    field.options = [
      { id: newFieldId(), label: "Opción 1" },
      { id: newFieldId(), label: "Opción 2" },
    ];
  }
  if (type === "scale") {
    field.min = 1;
    field.max = 5;
  }
  if (type === "matrix") {
    field.rows = [{ id: newFieldId(), label: "Enunciado 1" }];
    field.columns = [
      { id: newFieldId(), label: "Muy en desacuerdo" },
      { id: newFieldId(), label: "En desacuerdo" },
      { id: newFieldId(), label: "De acuerdo" },
      { id: newFieldId(), label: "Muy de acuerdo" },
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
        if (!needsOptions) {
          delete next.options;
          delete next.allowOther;
        }
        if (next.type !== "single_choice") {
          delete next.allowOther;
        }
        if (next.type === "scale") {
          if (next.min == null) next.min = 1;
          if (next.max == null) next.max = 5;
        } else {
          delete next.min;
          delete next.max;
          delete next.minLabel;
          delete next.maxLabel;
        }
        if (next.type === "matrix") {
          if (!next.rows || next.rows.length === 0) {
            next.rows = [{ id: newFieldId(), label: "Enunciado 1" }];
          }
          if (!next.columns || next.columns.length === 0) {
            next.columns = [
              { id: newFieldId(), label: "Muy en desacuerdo" },
              { id: newFieldId(), label: "En desacuerdo" },
              { id: newFieldId(), label: "De acuerdo" },
              { id: newFieldId(), label: "Muy de acuerdo" },
            ];
          }
        } else {
          delete next.rows;
          delete next.columns;
        }
        if (next.type === "section") {
          next.required = false;
        }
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
      <Sortable
        value={fields}
        onValueChange={setFields}
        getItemValue={(field) => field.id}
      >
        <SortableContent asChild>
          <ul className="space-y-4">
            {fields.map((field, index) => {
              const choiceSources = fields
                .slice(0, index)
                .filter(
                  (f) =>
                    (f.type === "single_choice" || f.type === "multi_choice") &&
                    (f.options?.length ?? 0) > 0,
                );
              const conditionSource = field.visibleWhen
                ? choiceSources.find((f) => f.id === field.visibleWhen?.fieldId)
                : undefined;

              return (
                <SortableItem key={field.id} value={field.id} asChild>
                  <li className="space-y-3 rounded-2xl border border-black/10 bg-white p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <SortableItemHandle asChild>
                          <Button
                            type="button"
                            size="icon-sm"
                            variant="ghost"
                            aria-label={`Mover campo ${index + 1}`}
                          >
                            <GripVertical />
                          </Button>
                        </SortableItemHandle>
                        <p className="ams-heading text-sm font-bold text-ams-navy">
                          {field.type === "section"
                            ? `Sección · Campo ${index + 1}`
                            : `Campo ${index + 1}`}
                        </p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setFields((prev) =>
                            prev.filter((_, i) => i !== index),
                          )
                        }
                      >
                        <Trash2 className="size-4" />
                        Quitar
                      </Button>
                    </div>
                    <div className="grid gap-3 md:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor={`${baseId}-label-${field.id}`}>
                          {field.type === "section"
                            ? "Título de sección"
                            : "Etiqueta"}
                        </Label>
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
                        <Label htmlFor={`${baseId}-type-${field.id}`}>
                          Tipo
                        </Label>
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
                        {field.type === "section"
                          ? "Descripción de sección (opcional)"
                          : "Texto de ayuda (opcional)"}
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
                    {field.type !== "section" ? (
                      <div className="flex items-center gap-2">
                        <Checkbox
                          id={`${baseId}-required-${field.id}`}
                          checked={field.required}
                          onCheckedChange={(checked) =>
                            updateField(index, { required: checked === true })
                          }
                        />
                        <Label
                          htmlFor={`${baseId}-required-${field.id}`}
                          className="font-normal"
                        >
                          Obligatorio
                        </Label>
                      </div>
                    ) : null}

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
                        <div className="flex flex-wrap items-center gap-4 pt-1">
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
                          {field.type === "single_choice" ? (
                            <div className="flex items-center gap-2">
                              <Checkbox
                                id={`${baseId}-other-${field.id}`}
                                checked={Boolean(field.allowOther)}
                                onCheckedChange={(checked) =>
                                  updateField(index, {
                                    allowOther: checked === true || undefined,
                                  })
                                }
                              />
                              <Label
                                htmlFor={`${baseId}-other-${field.id}`}
                                className="text-xs font-normal"
                              >
                                Permitir «Otros» (texto libre)
                              </Label>
                            </div>
                          ) : null}
                        </div>
                      </div>
                    )}

                    {field.type === "scale" ? (
                      <div className="grid gap-3 rounded-xl bg-ams-soft/60 p-3 sm:grid-cols-2">
                        <div className="space-y-1">
                          <Label
                            htmlFor={`${baseId}-scale-min-${field.id}`}
                            className="text-xs"
                          >
                            Mínimo
                          </Label>
                          <Input
                            id={`${baseId}-scale-min-${field.id}`}
                            type="number"
                            min={0}
                            max={9}
                            value={field.min ?? 1}
                            onChange={(e) =>
                              updateField(index, {
                                min: Number(e.target.value),
                              })
                            }
                          />
                        </div>
                        <div className="space-y-1">
                          <Label
                            htmlFor={`${baseId}-scale-max-${field.id}`}
                            className="text-xs"
                          >
                            Máximo
                          </Label>
                          <Input
                            id={`${baseId}-scale-max-${field.id}`}
                            type="number"
                            min={1}
                            max={10}
                            value={field.max ?? 5}
                            onChange={(e) =>
                              updateField(index, {
                                max: Number(e.target.value),
                              })
                            }
                          />
                        </div>
                        <div className="space-y-1">
                          <Label
                            htmlFor={`${baseId}-scale-min-label-${field.id}`}
                            className="text-xs"
                          >
                            Etiqueta mínimo (opcional)
                          </Label>
                          <Input
                            id={`${baseId}-scale-min-label-${field.id}`}
                            value={field.minLabel ?? ""}
                            onChange={(e) =>
                              updateField(index, {
                                minLabel: e.target.value || undefined,
                              })
                            }
                          />
                        </div>
                        <div className="space-y-1">
                          <Label
                            htmlFor={`${baseId}-scale-max-label-${field.id}`}
                            className="text-xs"
                          >
                            Etiqueta máximo (opcional)
                          </Label>
                          <Input
                            id={`${baseId}-scale-max-label-${field.id}`}
                            value={field.maxLabel ?? ""}
                            onChange={(e) =>
                              updateField(index, {
                                maxLabel: e.target.value || undefined,
                              })
                            }
                          />
                        </div>
                      </div>
                    ) : null}

                    {field.type === "matrix" ? (
                      <div className="grid gap-3 rounded-xl bg-ams-soft/60 p-3 md:grid-cols-2">
                        <div className="space-y-2">
                          <p className="ams-heading text-xs font-bold uppercase tracking-wide text-ams-navy">
                            Filas (enunciados)
                          </p>
                          {(field.rows ?? []).map((row, rowIndex) => (
                            <div key={row.id} className="flex gap-2">
                              <Input
                                value={row.label}
                                onChange={(e) => {
                                  const rows = [...(field.rows ?? [])];
                                  rows[rowIndex] = {
                                    ...row,
                                    label: e.target.value,
                                  };
                                  updateField(index, { rows });
                                }}
                                required
                              />
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  updateField(index, {
                                    rows: (field.rows ?? []).filter(
                                      (_, i) => i !== rowIndex,
                                    ),
                                  })
                                }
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
                                rows: [
                                  ...(field.rows ?? []),
                                  {
                                    id: newFieldId(),
                                    label: `Enunciado ${(field.rows?.length ?? 0) + 1}`,
                                  },
                                ],
                              })
                            }
                          >
                            <Plus className="size-4" />
                            Fila
                          </Button>
                        </div>
                        <div className="space-y-2">
                          <p className="ams-heading text-xs font-bold uppercase tracking-wide text-ams-navy">
                            Columnas (escala)
                          </p>
                          {(field.columns ?? []).map((col, colIndex) => (
                            <div key={col.id} className="flex gap-2">
                              <Input
                                value={col.label}
                                onChange={(e) => {
                                  const columns = [...(field.columns ?? [])];
                                  columns[colIndex] = {
                                    ...col,
                                    label: e.target.value,
                                  };
                                  updateField(index, { columns });
                                }}
                                required
                              />
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  updateField(index, {
                                    columns: (field.columns ?? []).filter(
                                      (_, i) => i !== colIndex,
                                    ),
                                  })
                                }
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
                                columns: [
                                  ...(field.columns ?? []),
                                  {
                                    id: newFieldId(),
                                    label: `Columna ${(field.columns?.length ?? 0) + 1}`,
                                  },
                                ],
                              })
                            }
                          >
                            <Plus className="size-4" />
                            Columna
                          </Button>
                        </div>
                      </div>
                    ) : null}

                    {choiceSources.length > 0 ? (
                      <div className="space-y-2 rounded-xl border border-black/10 p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-ams-navy">
                            Mostrar solo si... (opcional)
                          </p>
                          {field.visibleWhen ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() =>
                                updateField(index, { visibleWhen: undefined })
                              }
                            >
                              Quitar condición
                            </Button>
                          ) : null}
                        </div>
                        <Select
                          value={field.visibleWhen?.fieldId ?? "__always__"}
                          onValueChange={(value) => {
                            if (value === "__always__") {
                              updateField(index, { visibleWhen: undefined });
                            } else {
                              const src = choiceSources.find(
                                (f) => f.id === value,
                              );
                              const firstOpt = src?.options?.[0]?.id;
                              updateField(index, {
                                visibleWhen: firstOpt
                                  ? { fieldId: value, optionIds: [firstOpt] }
                                  : undefined,
                              });
                            }
                          }}
                        >
                          <SelectTrigger className="w-full">
                            <SelectValue placeholder="Siempre visible" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="__always__">
                              Siempre visible
                            </SelectItem>
                            {choiceSources.map((src) => (
                              <SelectItem key={src.id} value={src.id}>
                                {src.label || "Campo sin etiqueta"}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        {conditionSource && field.visibleWhen ? (
                          <div className="flex flex-wrap gap-3 pt-1">
                            {(conditionSource.options ?? []).map((opt) => {
                              const checked =
                                field.visibleWhen!.optionIds.includes(opt.id);
                              return (
                                <div
                                  key={opt.id}
                                  className="flex items-center gap-1.5"
                                >
                                  <Checkbox
                                    id={`${baseId}-cond-${field.id}-${opt.id}`}
                                    checked={checked}
                                    onCheckedChange={(next) => {
                                      const current =
                                        field.visibleWhen!.optionIds;
                                      const nextIds =
                                        next === true
                                          ? [...current, opt.id]
                                          : current.filter(
                                              (id) => id !== opt.id,
                                            );
                                      updateField(index, {
                                        visibleWhen:
                                          nextIds.length > 0
                                            ? {
                                                fieldId: conditionSource.id,
                                                optionIds: nextIds,
                                              }
                                            : undefined,
                                      });
                                    }}
                                  />
                                  <Label
                                    htmlFor={`${baseId}-cond-${field.id}-${opt.id}`}
                                    className="text-xs font-normal"
                                  >
                                    {opt.label}
                                  </Label>
                                </div>
                              );
                            })}
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </li>
                </SortableItem>
              );
            })}
          </ul>
        </SortableContent>
      </Sortable>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={() => setFields((prev) => [...prev, emptyField()])}
        >
          <Plus className="size-4" />
          Agregar campo
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => setFields((prev) => [...prev, emptyField("section")])}
        >
          <Plus className="size-4" />
          Agregar sección
        </Button>
      </div>
    </div>
  );
}

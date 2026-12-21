import { and, desc, eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";

import type { db } from "./index";
import {
  type FormAnswers,
  type FormField,
  type FormFieldCondition,
  type FormFieldOption,
  getVisibleFieldIds,
  isFormFieldType,
  isFormFileAnswer,
  isFormOtherAnswer,
} from "./forms-types";
import {
  amsFormResponses,
  amsForms,
  amsFormVersions,
  competitions,
} from "./schema";

export type {
  FormAnswers,
  FormAnswerValue,
  FormField,
  FormFieldCondition,
  FormFieldOption,
  FormFieldType,
  FormFileAnswer,
  FormMatrixAnswer,
  FormOtherAnswer,
} from "./forms-types";
export {
  FORM_FIELD_TYPES,
  getVisibleFieldIds,
  isFormFieldType,
  isFormFileAnswer,
  isFormOtherAnswer,
  matchesCondition,
} from "./forms-types";

export class FormsError extends Error {}

type DbOrTx = Pick<
  typeof db,
  "select" | "insert" | "update" | "delete" | "query"
>;

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeSlug(value: string): string {
  return value.trim().toLowerCase();
}

export function assertValidSlug(slug: string): string {
  const normalized = normalizeSlug(slug);
  if (!normalized || normalized.length > 80 || !SLUG_RE.test(normalized)) {
    throw new FormsError(
      "El slug debe usar minúsculas, números y guiones (ej. responsabilidades-organizador).",
    );
  }
  return normalized;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function normalizeOption(
  value: unknown,
  index: number,
  kind = "Opción",
): FormFieldOption {
  const row = asRecord(value);
  if (!row) throw new FormsError(`${kind} ${index + 1} inválida`);
  const id =
    typeof row.id === "string" && row.id.trim()
      ? row.id.trim()
      : randomUUID();
  const label = typeof row.label === "string" ? row.label.trim() : "";
  if (!label) throw new FormsError(`${kind} ${index + 1} necesita etiqueta`);
  if (label.length > 300) {
    throw new FormsError(`${kind} ${index + 1} es demasiado larga`);
  }
  return { id, label };
}

function normalizeCondition(value: unknown): FormFieldCondition | undefined {
  if (value == null) return undefined;
  const row = asRecord(value);
  if (!row) return undefined;
  const fieldId = typeof row.fieldId === "string" ? row.fieldId.trim() : "";
  if (!fieldId) return undefined;
  const optionIds = Array.isArray(row.optionIds)
    ? [
        ...new Set(
          row.optionIds
            .filter((v): v is string => typeof v === "string")
            .map((v) => v.trim())
            .filter(Boolean),
        ),
      ]
    : [];
  if (optionIds.length === 0) return undefined;
  return { fieldId, optionIds };
}

/** Normalize and validate a draft/published field list. */
export function normalizeFormFields(value: unknown): FormField[] {
  if (!Array.isArray(value)) {
    throw new FormsError("Los campos del formulario no son válidos");
  }
  if (value.length > 100) {
    throw new FormsError("Demasiados campos (máximo 100)");
  }

  const seenIds = new Set<string>();
  const fields: FormField[] = [];

  for (let i = 0; i < value.length; i += 1) {
    const row = asRecord(value[i]);
    if (!row) throw new FormsError(`Campo ${i + 1} inválido`);

    const id =
      typeof row.id === "string" && row.id.trim()
        ? row.id.trim()
        : randomUUID();
    if (seenIds.has(id)) {
      throw new FormsError("Hay campos duplicados en el formulario");
    }
    seenIds.add(id);

    if (!isFormFieldType(row.type)) {
      throw new FormsError(`Tipo de campo no válido en el campo ${i + 1}`);
    }

    const label = typeof row.label === "string" ? row.label.trim() : "";
    if (!label) throw new FormsError(`El campo ${i + 1} necesita una etiqueta`);
    if (label.length > 300) {
      throw new FormsError(`La etiqueta del campo ${i + 1} es demasiado larga`);
    }

    const helpText =
      typeof row.helpText === "string" && row.helpText.trim()
        ? row.helpText.trim().slice(0, 1000)
        : undefined;

    const required = row.type === "section" ? false : Boolean(row.required);
    const visibleWhen = normalizeCondition(row.visibleWhen);

    const field: FormField = {
      id,
      type: row.type,
      label,
      ...(helpText ? { helpText } : {}),
      required,
      ...(visibleWhen ? { visibleWhen } : {}),
    };

    if (row.type === "single_choice" || row.type === "multi_choice") {
      if (!Array.isArray(row.options) || row.options.length === 0) {
        throw new FormsError(
          `El campo «${label}» necesita al menos una opción`,
        );
      }
      field.options = row.options.map((option, optionIndex) =>
        normalizeOption(option, optionIndex),
      );
      if (row.type === "single_choice" && row.allowOther) {
        field.allowOther = true;
      }
    }

    if (row.type === "matrix") {
      if (!Array.isArray(row.rows) || row.rows.length === 0) {
        throw new FormsError(`La matriz «${label}» necesita al menos una fila`);
      }
      if (!Array.isArray(row.columns) || row.columns.length === 0) {
        throw new FormsError(
          `La matriz «${label}» necesita al menos una columna`,
        );
      }
      field.rows = row.rows.map((r, idx) => normalizeOption(r, idx, "Fila"));
      field.columns = row.columns.map((c, idx) =>
        normalizeOption(c, idx, "Columna"),
      );
    }

    if (row.type === "scale") {
      const min =
        typeof row.min === "number" && Number.isInteger(row.min) ? row.min : 1;
      const max =
        typeof row.max === "number" && Number.isInteger(row.max) ? row.max : 5;
      if (min < 0 || max > 10 || min >= max) {
        throw new FormsError(
          `La escala «${label}» debe tener un rango válido (ej. 1 a 5)`,
        );
      }
      field.min = min;
      field.max = max;
      if (typeof row.minLabel === "string" && row.minLabel.trim()) {
        field.minLabel = row.minLabel.trim().slice(0, 100);
      }
      if (typeof row.maxLabel === "string" && row.maxLabel.trim()) {
        field.maxLabel = row.maxLabel.trim().slice(0, 100);
      }
    }

    fields.push(field);
  }

  return fields;
}

/** Validate answers against a published field schema. */
export function validateFormAnswers(
  fields: FormField[],
  raw: unknown,
): FormAnswers {
  const input = asRecord(raw) ?? {};
  const answers: FormAnswers = {};

  // Evaluate visibility sequentially using validated answers so far (and raw for forward refs).
  const visibleIds = getVisibleFieldIds(fields, input as FormAnswers);

  for (const field of fields) {
    if (field.type === "section") continue;
    if (!visibleIds.has(field.id)) continue;

    const value = input[field.id];

    if (value === undefined || value === null || value === "") {
      if (field.required) {
        throw new FormsError(`Completa: ${field.label}`);
      }
      continue;
    }

    switch (field.type) {
      case "short_text":
      case "long_text": {
        if (typeof value !== "string") {
          throw new FormsError(`Respuesta inválida en «${field.label}»`);
        }
        const text = value.trim();
        if (!text) {
          if (field.required) throw new FormsError(`Completa: ${field.label}`);
          break;
        }
        const max = field.type === "short_text" ? 500 : 5000;
        if (text.length > max) {
          throw new FormsError(`«${field.label}» es demasiado largo`);
        }
        answers[field.id] = text;
        break;
      }
      case "email": {
        if (typeof value !== "string") {
          throw new FormsError(`Correo inválido en «${field.label}»`);
        }
        const email = value.trim().toLowerCase();
        if (!email) {
          if (field.required) throw new FormsError(`Completa: ${field.label}`);
          break;
        }
        if (email.length > 254 || !EMAIL_RE.test(email)) {
          throw new FormsError(`Correo inválido en «${field.label}»`);
        }
        answers[field.id] = email;
        break;
      }
      case "checkbox": {
        if (typeof value !== "boolean") {
          throw new FormsError(`Respuesta inválida en «${field.label}»`);
        }
        if (field.required && value !== true) {
          throw new FormsError(`Debes aceptar: ${field.label}`);
        }
        answers[field.id] = value;
        break;
      }
      case "single_choice": {
        if (field.allowOther && isFormOtherAnswer(value)) {
          const text = value.other.trim();
          if (!text) {
            if (field.required) {
              throw new FormsError(`Especifica «Otros» en «${field.label}»`);
            }
            break;
          }
          if (text.length > 500) {
            throw new FormsError(`«${field.label}» es demasiado largo`);
          }
          answers[field.id] = { other: text };
          break;
        }
        if (typeof value !== "string") {
          throw new FormsError(`Elige una opción en «${field.label}»`);
        }
        const optionIds = new Set((field.options ?? []).map((o) => o.id));
        if (!optionIds.has(value)) {
          throw new FormsError(`Opción inválida en «${field.label}»`);
        }
        answers[field.id] = value;
        break;
      }
      case "multi_choice": {
        if (!Array.isArray(value) || value.some((v) => typeof v !== "string")) {
          throw new FormsError(`Elige opciones en «${field.label}»`);
        }
        const selected = value as string[];
        if (field.required && selected.length === 0) {
          throw new FormsError(`Completa: ${field.label}`);
        }
        const optionIds = new Set((field.options ?? []).map((o) => o.id));
        if (selected.some((id) => !optionIds.has(id))) {
          throw new FormsError(`Opción inválida en «${field.label}»`);
        }
        answers[field.id] = [...new Set(selected)];
        break;
      }
      case "scale": {
        const min = field.min ?? 1;
        const max = field.max ?? 5;
        const num =
          typeof value === "number"
            ? value
            : typeof value === "string" && /^\d+$/.test(value.trim())
              ? Number(value.trim())
              : NaN;
        if (!Number.isInteger(num) || num < min || num > max) {
          throw new FormsError(
            `Elige un valor del ${min} al ${max} en «${field.label}»`,
          );
        }
        answers[field.id] = num;
        break;
      }
      case "matrix": {
        const rowMap = asRecord(value);
        if (!rowMap) {
          throw new FormsError(`Respuesta inválida en «${field.label}»`);
        }
        const rows = field.rows ?? [];
        const colIds = new Set((field.columns ?? []).map((c) => c.id));
        const cleaned: Record<string, string> = {};

        for (const row of rows) {
          const colVal = rowMap[row.id];
          if (colVal === undefined || colVal === null || colVal === "") {
            if (field.required) {
              throw new FormsError(
                `Completa «${row.label}» en «${field.label}»`,
              );
            }
            continue;
          }
          if (typeof colVal !== "string" || !colIds.has(colVal)) {
            throw new FormsError(
              `Opción inválida en «${row.label}» de «${field.label}»`,
            );
          }
          cleaned[row.id] = colVal;
        }

        if (Object.keys(cleaned).length > 0) {
          answers[field.id] = cleaned;
        }
        break;
      }
      case "file": {
        if (!isFormFileAnswer(value)) {
          throw new FormsError(`Archivo inválido en «${field.label}»`);
        }
        answers[field.id] = {
          key: value.key.trim(),
          url: value.url.trim(),
          name: value.name.trim().slice(0, 255),
        };
        break;
      }
      default: {
        const _exhaustive: never = field.type;
        throw new FormsError(`Tipo no soportado: ${_exhaustive}`);
      }
    }
  }

  return answers;
}

export async function publishForm(
  dbOrTx: DbOrTx,
  formId: number,
  actorUserId: string | null,
): Promise<{ versionId: number; version: number }> {
  const form = await dbOrTx.query.amsForms.findFirst({
    where: eq(amsForms.id, formId),
    columns: {
      id: true,
      status: true,
      draftFields: true,
    },
  });
  if (!form) throw new FormsError("Formulario no encontrado");
  if (form.status === "archived") {
    throw new FormsError("No se puede publicar un formulario archivado");
  }

  const fields = normalizeFormFields(form.draftFields);
  if (fields.length === 0) {
    throw new FormsError("Agrega al menos un campo antes de publicar");
  }

  const [latest] = await dbOrTx
    .select({ version: amsFormVersions.version })
    .from(amsFormVersions)
    .where(eq(amsFormVersions.formId, formId))
    .orderBy(desc(amsFormVersions.version))
    .limit(1);

  const nextVersion = (latest?.version ?? 0) + 1;

  const [created] = await dbOrTx
    .insert(amsFormVersions)
    .values({
      formId,
      version: nextVersion,
      fields,
      publishedByUserId: actorUserId,
    })
    .returning({ id: amsFormVersions.id, version: amsFormVersions.version });

  if (!created) throw new FormsError("No se pudo publicar el formulario");

  await dbOrTx
    .update(amsForms)
    .set({
      status: "published",
      publishedVersionId: created.id,
      draftFields: fields,
      updatedAt: new Date(),
    })
    .where(eq(amsForms.id, formId));

  return { versionId: created.id, version: created.version };
}

export async function submitFormResponse(
  dbOrTx: DbOrTx,
  input: {
    formId?: number;
    slug?: string;
    competitionId?: number | null;
    respondentUserId: string | null;
    answers: unknown;
  },
): Promise<{ responseId: number }> {
  const form =
    input.formId != null
      ? await dbOrTx.query.amsForms.findFirst({
          where: eq(amsForms.id, input.formId),
        })
      : input.slug
        ? await dbOrTx.query.amsForms.findFirst({
            where: eq(amsForms.slug, normalizeSlug(input.slug)),
          })
        : null;

  if (!form) throw new FormsError("Formulario no encontrado");
  if (form.status !== "published" || !form.publishedVersionId) {
    throw new FormsError("Este formulario no está publicado");
  }
  if (form.requireSignIn && !input.respondentUserId) {
    throw new FormsError("Inicia sesión para enviar este formulario");
  }

  let competitionId: number | null = null;
  if (input.competitionId != null) {
    const comp = await dbOrTx.query.competitions.findFirst({
      where: eq(competitions.id, input.competitionId),
      columns: { id: true },
    });
    if (!comp) throw new FormsError("Competencia no encontrada");
    competitionId = comp.id;
  }
  if (form.requireCompetition && competitionId == null) {
    throw new FormsError(
      "Este formulario solo puede enviarse desde el enlace de una competencia.",
    );
  }

  const version = await dbOrTx.query.amsFormVersions.findFirst({
    where: eq(amsFormVersions.id, form.publishedVersionId),
  });
  if (!version) throw new FormsError("Versión publicada no encontrada");

  if (form.oneResponsePerUser && input.respondentUserId) {
    const existing = await dbOrTx.query.amsFormResponses.findFirst({
      where: and(
        eq(amsFormResponses.formId, form.id),
        eq(amsFormResponses.respondentUserId, input.respondentUserId),
      ),
      columns: { id: true },
    });
    if (existing) {
      throw new FormsError("Ya enviaste una respuesta a este formulario");
    }
  }

  const answers = validateFormAnswers(version.fields, input.answers);

  try {
    const [created] = await dbOrTx
      .insert(amsFormResponses)
      .values({
        formId: form.id,
        formVersionId: version.id,
        competitionId,
        respondentUserId: input.respondentUserId,
        answers,
      })
      .returning({ id: amsFormResponses.id });

    if (!created) throw new FormsError("No se pudo guardar la respuesta");
    return { responseId: created.id };
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "23505"
    ) {
      throw new FormsError("Ya enviaste una respuesta a este formulario");
    }
    throw error;
  }
}

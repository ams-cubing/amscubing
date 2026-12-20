/** Client-safe AMS form field / answer types (no DB imports). */

export const FORM_FIELD_TYPES = [
  "section",
  "short_text",
  "long_text",
  "email",
  "single_choice",
  "multi_choice",
  "checkbox",
  "scale",
  "matrix",
  "file",
] as const;

export type FormFieldType = (typeof FORM_FIELD_TYPES)[number];

export type FormFieldOption = {
  id: string;
  label: string;
};

export type FormFieldCondition = {
  fieldId: string;
  optionIds: string[];
};

export type FormField = {
  id: string;
  type: FormFieldType;
  label: string;
  helpText?: string;
  required: boolean;
  options?: FormFieldOption[];
  allowOther?: boolean;
  rows?: FormFieldOption[];
  columns?: FormFieldOption[];
  min?: number;
  max?: number;
  minLabel?: string;
  maxLabel?: string;
  visibleWhen?: FormFieldCondition;
};

export type FormFileAnswer = {
  key: string;
  url: string;
  name: string;
};

export type FormOtherAnswer = {
  other: string;
};

export type FormMatrixAnswer = Record<string, string>;

export type FormAnswerValue =
  | string
  | string[]
  | number
  | boolean
  | FormFileAnswer
  | FormOtherAnswer
  | FormMatrixAnswer
  | null;

export type FormAnswers = Record<string, FormAnswerValue>;

export function isFormFieldType(value: unknown): value is FormFieldType {
  return (
    typeof value === "string" &&
    (FORM_FIELD_TYPES as readonly string[]).includes(value)
  );
}

export function isFormOtherAnswer(value: unknown): value is FormOtherAnswer {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    "other" in value &&
    typeof (value as FormOtherAnswer).other === "string"
  );
}

export function isFormFileAnswer(value: unknown): value is FormFileAnswer {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.key === "string" &&
    row.key.trim().length > 0 &&
    typeof row.url === "string" &&
    row.url.trim().length > 0 &&
    typeof row.name === "string" &&
    row.name.trim().length > 0
  );
}

export function matchesCondition(
  condition: FormFieldCondition | undefined,
  answers: FormAnswers,
): boolean {
  if (!condition) return true;
  const target = answers[condition.fieldId];
  if (typeof target === "string") {
    return condition.optionIds.includes(target);
  }
  if (Array.isArray(target)) {
    return target.some((id) => condition.optionIds.includes(id));
  }
  return false;
}

/**
 * Compute visible field IDs given current answers.
 * A `section` field's `visibleWhen` applies to all subsequent fields until the next `section`.
 */
export function getVisibleFieldIds(
  fields: FormField[],
  answers: FormAnswers,
): Set<string> {
  const visible = new Set<string>();
  let currentSectionVisible = true;

  for (const field of fields) {
    if (field.type === "section") {
      currentSectionVisible = matchesCondition(field.visibleWhen, answers);
      if (currentSectionVisible) {
        visible.add(field.id);
      }
      continue;
    }

    if (currentSectionVisible && matchesCondition(field.visibleWhen, answers)) {
      visible.add(field.id);
    }
  }

  return visible;
}

/** Client-safe AMS form field / answer types (no DB imports). */

export const FORM_FIELD_TYPES = [
  "short_text",
  "long_text",
  "email",
  "single_choice",
  "multi_choice",
  "checkbox",
  "file",
] as const;

export type FormFieldType = (typeof FORM_FIELD_TYPES)[number];

export type FormFieldOption = {
  id: string;
  label: string;
};

export type FormField = {
  id: string;
  type: FormFieldType;
  label: string;
  helpText?: string;
  required: boolean;
  options?: FormFieldOption[];
};

export type FormFileAnswer = {
  key: string;
  url: string;
  name: string;
};

export type FormAnswerValue =
  | string
  | string[]
  | boolean
  | FormFileAnswer
  | null;

export type FormAnswers = Record<string, FormAnswerValue>;

export function isFormFieldType(value: unknown): value is FormFieldType {
  return (
    typeof value === "string" &&
    (FORM_FIELD_TYPES as readonly string[]).includes(value)
  );
}

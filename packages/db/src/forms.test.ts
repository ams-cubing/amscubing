import { describe, expect, it } from "vitest";

import {
  assertValidSlug,
  FormsError,
  normalizeFormFields,
  validateFormAnswers,
} from "./forms";

const baseFields = normalizeFormFields([
  {
    id: "name",
    type: "short_text",
    label: "Nombre",
    required: true,
  },
  {
    id: "accept",
    type: "checkbox",
    label: "Acepto",
    required: true,
  },
  {
    id: "role",
    type: "single_choice",
    label: "Rol",
    required: true,
    options: [
      { id: "org", label: "Organizador" },
      { id: "staff", label: "Staff" },
    ],
  },
  {
    id: "skills",
    type: "multi_choice",
    label: "Habilidades",
    required: false,
    options: [
      { id: "judge", label: "Juez" },
      { id: "scramble", label: "Mezcla" },
    ],
  },
  {
    id: "proof",
    type: "file",
    label: "Comprobante",
    required: false,
  },
]);

describe("assertValidSlug", () => {
  it("normalizes and accepts simple slugs", () => {
    expect(assertValidSlug("  Responsabilidades-Organizador ")).toBe(
      "responsabilidades-organizador",
    );
  });

  it("rejects invalid slugs", () => {
    expect(() => assertValidSlug("Hello World")).toThrow(FormsError);
    expect(() => assertValidSlug("-bad")).toThrow(FormsError);
  });
});

describe("normalizeFormFields", () => {
  it("requires options for choice fields", () => {
    expect(() =>
      normalizeFormFields([
        { id: "x", type: "single_choice", label: "X", required: true },
      ]),
    ).toThrow(FormsError);
  });

  it("assigns ids when missing", () => {
    const fields = normalizeFormFields([
      { type: "short_text", label: "Hola", required: false },
    ]);
    expect(fields[0]?.id).toBeTruthy();
    expect(fields[0]?.label).toBe("Hola");
  });
});

describe("validateFormAnswers", () => {
  it("accepts a complete required payload", () => {
    const answers = validateFormAnswers(baseFields, {
      name: " Ana ",
      accept: true,
      role: "org",
      skills: ["judge"],
      proof: {
        key: "k1",
        url: "https://example.com/a.pdf",
        name: "a.pdf",
      },
    });

    expect(answers).toEqual({
      name: "Ana",
      accept: true,
      role: "org",
      skills: ["judge"],
      proof: {
        key: "k1",
        url: "https://example.com/a.pdf",
        name: "a.pdf",
      },
    });
  });

  it("rejects missing required checkbox acceptance", () => {
    expect(() =>
      validateFormAnswers(baseFields, {
        name: "Ana",
        accept: false,
        role: "org",
      }),
    ).toThrow(/aceptar/i);
  });

  it("rejects invalid choice ids", () => {
    expect(() =>
      validateFormAnswers(baseFields, {
        name: "Ana",
        accept: true,
        role: "nope",
      }),
    ).toThrow(FormsError);
  });

  it("allows omitting optional fields", () => {
    const answers = validateFormAnswers(baseFields, {
      name: "Ana",
      accept: true,
      role: "staff",
    });
    expect(answers.skills).toBeUndefined();
    expect(answers.proof).toBeUndefined();
  });
});

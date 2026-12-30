import { describe, expect, it } from "vitest";
import {
  archivedCourseRedirectSlug,
  courseHeadingTitle,
  courseStatusLabel,
  courseVersionLabel,
} from "./course-version";

describe("course version labels", () => {
  it("incluye la etiqueta de versión en el título visible", () => {
    expect(
      courseHeadingTitle({
        title: "Capacitación de Voluntarios",
        versionLabel: "2027",
      }),
    ).toBe("Capacitación de Voluntarios · 2027");
    expect(
      courseHeadingTitle({
        title: "Capacitación de Voluntarios",
        versionLabel: "  ",
      }),
    ).toBe("Capacitación de Voluntarios");
    expect(courseVersionLabel({ versionLabel: "2026" })).toBe("2026");
    expect(courseStatusLabel("archived")).toBe("Archivado");
  });
});

describe("archivedCourseRedirectSlug", () => {
  const published = { id: 12, slug: "capacitacion-de-staff-ams-2027" };

  it("redirige un slug archivado a la versión publicada", () => {
    expect(
      archivedCourseRedirectSlug({
        canManage: false,
        enrolled: false,
        status: "archived",
        currentId: 1,
        published,
      }),
    ).toBe("capacitacion-de-staff-ams-2027");
  });

  it("deja ver la versión archivada a quien administra o ya está inscrito", () => {
    expect(
      archivedCourseRedirectSlug({
        canManage: true,
        enrolled: false,
        status: "archived",
        currentId: 1,
        published,
      }),
    ).toBeNull();
    expect(
      archivedCourseRedirectSlug({
        canManage: false,
        enrolled: true,
        status: "archived",
        currentId: 1,
        published,
      }),
    ).toBeNull();
  });
});

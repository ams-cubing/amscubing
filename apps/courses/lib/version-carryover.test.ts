import { describe, expect, it } from "vitest";
import type { CourseQuestion } from "@workspace/db/schema";
import {
  diffCourseModules,
  selectCarryOverProgress,
  type DiffLesson,
  type DiffModule,
} from "./version-carryover";

function makeQuestion(overrides: Partial<CourseQuestion> = {}): CourseQuestion {
  return {
    id: "q1",
    prompt: "¿Cuál es el rol de un juez?",
    type: "choice",
    options: ["A", "B"],
    answers: ["A"],
    points: 1,
    ...overrides,
  };
}

function makeLesson(overrides: Partial<DiffLesson> = {}): DiffLesson {
  return {
    id: 1,
    moduleId: 10,
    sourceLessonId: null,
    title: "Lección 1",
    content: "<p>Contenido</p>",
    videoUrl: null,
    quiz: [],
    passPercent: 80,
    quizQuestionCount: 0,
    ...overrides,
  };
}

describe("diffCourseModules", () => {
  it("marks an identical module as unchanged using source IDs", () => {
    const priorModules: DiffModule[] = [{ id: 10, title: "Capturistas" }];
    const priorLessons: DiffLesson[] = [
      makeLesson({ id: 101, moduleId: 10, title: "WCA Live" }),
      makeLesson({
        id: 102,
        moduleId: 10,
        title: "Evaluación",
        quiz: [makeQuestion()],
      }),
    ];

    const currentModules: DiffModule[] = [
      { id: 20, sourceModuleId: 10, title: "Capturistas" },
    ];
    const currentLessons: DiffLesson[] = [
      makeLesson({
        id: 201,
        moduleId: 20,
        sourceLessonId: 101,
        title: "WCA Live",
      }),
      makeLesson({
        id: 202,
        moduleId: 20,
        sourceLessonId: 102,
        title: "Evaluación",
        quiz: [makeQuestion()],
      }),
    ];

    const diff = diffCourseModules(
      { modules: priorModules, lessons: priorLessons },
      { modules: currentModules, lessons: currentLessons },
    );

    expect(diff.changedModuleIds.size).toBe(0);
    expect(diff.unchangedModules.get(20)).toEqual({
      priorModuleId: 10,
      lessonPairs: [
        { priorLessonId: 101, currentLessonId: 201 },
        { priorLessonId: 102, currentLessonId: 202 },
      ],
    });
  });

  it("falls back to normalized title matching when source IDs are null", () => {
    const priorModules: DiffModule[] = [{ id: 10, title: "  Capturistas  " }];
    const priorLessons: DiffLesson[] = [
      makeLesson({ id: 101, moduleId: 10, title: "WCA   Live" }),
    ];

    const currentModules: DiffModule[] = [{ id: 20, title: "capturistas" }];
    const currentLessons: DiffLesson[] = [
      makeLesson({ id: 201, moduleId: 20, title: "WCA Live" }),
    ];

    const diff = diffCourseModules(
      { modules: priorModules, lessons: priorLessons },
      { modules: currentModules, lessons: currentLessons },
    );

    expect(diff.unchangedModules.has(20)).toBe(true);
    expect(diff.changedModuleIds.size).toBe(0);
  });

  it("marks a module as changed when lesson content, videoUrl, quiz, or passPercent changes", () => {
    const priorModules: DiffModule[] = [{ id: 10, title: "Jueces" }];
    const baseLesson = makeLesson({
      id: 101,
      moduleId: 10,
      title: "Inspección",
      quiz: [makeQuestion()],
      passPercent: 80,
    });

    const variants: Partial<DiffLesson>[] = [
      { content: "<p>Contenido 2027</p>" },
      { videoUrl: "https://example.com/video" },
      { passPercent: 90 },
      { quiz: [makeQuestion({ prompt: "Pregunta nueva" })] },
    ];

    for (const variant of variants) {
      const diff = diffCourseModules(
        { modules: priorModules, lessons: [baseLesson] },
        {
          modules: [{ id: 20, sourceModuleId: 10, title: "Jueces" }],
          lessons: [
            makeLesson({
              ...baseLesson,
              id: 201,
              moduleId: 20,
              sourceLessonId: 101,
              ...variant,
            }),
          ],
        },
      );
      expect(diff.changedModuleIds.has(20)).toBe(true);
      expect(diff.unchangedModules.has(20)).toBe(false);
    }
  });

  it("marks a module as changed when a lesson is added or removed", () => {
    const priorModules: DiffModule[] = [{ id: 10, title: "Mezclador" }];
    const priorLessons: DiffLesson[] = [
      makeLesson({ id: 101, moduleId: 10, title: "Antes de mezclar" }),
    ];

    const currentModules: DiffModule[] = [
      { id: 20, sourceModuleId: 10, title: "Mezclador" },
    ];
    const currentLessons: DiffLesson[] = [
      makeLesson({
        id: 201,
        moduleId: 20,
        sourceLessonId: 101,
        title: "Antes de mezclar",
      }),
      makeLesson({ id: 202, moduleId: 20, title: "FTO" }),
    ];

    const diff = diffCourseModules(
      { modules: priorModules, lessons: priorLessons },
      { modules: currentModules, lessons: currentLessons },
    );

    expect(diff.changedModuleIds.has(20)).toBe(true);
    expect(diff.unchangedModules.has(20)).toBe(false);
  });
});

describe("selectCarryOverProgress", () => {
  const completedAt = new Date("2026-06-01T12:00:00Z");

  it("carries over progress and quiz scores for a fully completed unchanged module", () => {
    const unchangedModules = new Map([
      [
        20,
        {
          priorModuleId: 10,
          lessonPairs: [
            { priorLessonId: 101, currentLessonId: 201 },
            { priorLessonId: 102, currentLessonId: 202 },
          ],
        },
      ],
    ]);

    const inserts = selectCarryOverProgress({
      unchangedModules,
      priorLessons: [
        makeLesson({ id: 101, quiz: [] }),
        makeLesson({ id: 102, quiz: [makeQuestion()] }),
      ],
      priorProgress: [
        { lessonId: 101, score: null, completedAt },
        { lessonId: 102, score: 95, completedAt },
      ],
      priorCourseCompletedAt: null,
    });

    expect(inserts).toEqual([
      { lessonId: 201, score: null, completedAt },
      { lessonId: 202, score: 95, completedAt },
    ]);
  });

  it("does not carry over a module that was only partially completed", () => {
    const unchangedModules = new Map([
      [
        20,
        {
          priorModuleId: 10,
          lessonPairs: [
            { priorLessonId: 101, currentLessonId: 201 },
            { priorLessonId: 102, currentLessonId: 202 },
          ],
        },
      ],
    ]);

    const inserts = selectCarryOverProgress({
      unchangedModules,
      priorLessons: [
        makeLesson({ id: 101, quiz: [] }),
        makeLesson({ id: 102, quiz: [makeQuestion()] }),
      ],
      priorProgress: [{ lessonId: 101, score: null, completedAt }],
      priorCourseCompletedAt: null,
    });

    expect(inserts).toEqual([]);
  });

  it("counts readings without explicit progress rows when the prior course was completed (legacy WordPress)", () => {
    const unchangedModules = new Map([
      [
        20,
        {
          priorModuleId: 10,
          lessonPairs: [
            { priorLessonId: 101, currentLessonId: 201 },
            { priorLessonId: 102, currentLessonId: 202 },
          ],
        },
      ],
    ]);

    const inserts = selectCarryOverProgress({
      unchangedModules,
      priorLessons: [
        makeLesson({ id: 101, quiz: [] }),
        makeLesson({ id: 102, quiz: [makeQuestion()] }),
      ],
      priorProgress: [{ lessonId: 102, score: 88, completedAt }],
      priorCourseCompletedAt: completedAt,
    });

    expect(inserts).toEqual([
      { lessonId: 201, score: null, completedAt },
      { lessonId: 202, score: 88, completedAt },
    ]);
  });
});

import type { db } from "@workspace/db";
import {
  courseEnrollments,
  courseLessons,
  courseModules,
  courseProgress,
  type CourseQuestion,
} from "@workspace/db/schema";
import { and, eq } from "drizzle-orm";

export type DiffModule = {
  id: number;
  sourceModuleId?: number | null;
  title: string;
};

export type DiffLesson = {
  id: number;
  moduleId: number | null;
  sourceLessonId?: number | null;
  title: string;
  content: string;
  videoUrl: string | null;
  quiz: CourseQuestion[];
  passPercent: number;
  quizQuestionCount: number;
};

export type UnchangedModuleMatch = {
  priorModuleId: number;
  lessonPairs: { priorLessonId: number; currentLessonId: number }[];
};

export type CourseModuleDiff = {
  unchangedModules: Map<number, UnchangedModuleMatch>;
  changedModuleIds: Set<number>;
};

type DbOrTx = Pick<typeof db, "select" | "insert">;

function normalizeTitle(title: string): string {
  return title.trim().replace(/\s+/g, " ").toLowerCase();
}

function normalizeContent(content: string): string {
  return content.replace(/\r\n/g, "\n").trim();
}

function canonicalizeQuiz(quiz: CourseQuestion[]): string {
  const normalized = quiz.map((q) => ({
    id: q.id,
    prompt: q.prompt.trim(),
    type: q.type,
    options: q.options.map((o) => o.trim()),
    answers: q.answers.map((a) => a.trim()),
    points: q.points,
    images: (q.images ?? []).map((img) => ({
      src: img.src.trim(),
      alt: img.alt.trim(),
    })),
  }));
  return JSON.stringify(normalized);
}

function lessonFingerprint(lesson: DiffLesson): string {
  return JSON.stringify({
    title: normalizeTitle(lesson.title),
    content: normalizeContent(lesson.content),
    videoUrl: lesson.videoUrl?.trim() || null,
    passPercent: lesson.passPercent,
    quizQuestionCount: lesson.quizQuestionCount,
    quiz: canonicalizeQuiz(lesson.quiz),
  });
}

function groupLessonsByModule(lessons: DiffLesson[]): Map<number, DiffLesson[]> {
  const byModule = new Map<number, DiffLesson[]>();
  for (const lesson of lessons) {
    if (lesson.moduleId === null) continue;
    const list = byModule.get(lesson.moduleId) ?? [];
    list.push(lesson);
    byModule.set(lesson.moduleId, list);
  }
  return byModule;
}

/**
 * Compares modules and lessons between a prior course version and a current
 * version. A module is unchanged iff it matches a prior module (by
 * sourceModuleId or normalized title fallback), has the same number of lessons,
 * and every lesson matches a prior lesson with an identical content/quiz
 * fingerprint.
 */
export function diffCourseModules(
  prior: { modules: DiffModule[]; lessons: DiffLesson[] },
  current: { modules: DiffModule[]; lessons: DiffLesson[] },
): CourseModuleDiff {
  const unchangedModules = new Map<number, UnchangedModuleMatch>();
  const changedModuleIds = new Set<number>();

  const priorModuleById = new Map(prior.modules.map((m) => [m.id, m]));
  const priorModuleByTitle = new Map<string, DiffModule[]>();
  for (const m of prior.modules) {
    const key = normalizeTitle(m.title);
    const list = priorModuleByTitle.get(key) ?? [];
    list.push(m);
    priorModuleByTitle.set(key, list);
  }

  const priorLessonsByModule = groupLessonsByModule(prior.lessons);
  const currentLessonsByModule = groupLessonsByModule(current.lessons);

  for (const curMod of current.modules) {
    let matchedPriorMod: DiffModule | undefined;
    if (curMod.sourceModuleId != null) {
      matchedPriorMod = priorModuleById.get(curMod.sourceModuleId);
    } else {
      const candidates = priorModuleByTitle.get(normalizeTitle(curMod.title));
      if (candidates?.length === 1) {
        matchedPriorMod = candidates[0];
      }
    }

    if (!matchedPriorMod) {
      changedModuleIds.add(curMod.id);
      continue;
    }

    const priorModLessons = priorLessonsByModule.get(matchedPriorMod.id) ?? [];
    const curModLessons = currentLessonsByModule.get(curMod.id) ?? [];

    if (priorModLessons.length !== curModLessons.length) {
      changedModuleIds.add(curMod.id);
      continue;
    }

    const priorLessonById = new Map(priorModLessons.map((l) => [l.id, l]));
    const priorLessonByTitle = new Map<string, DiffLesson[]>();
    for (const l of priorModLessons) {
      const key = normalizeTitle(l.title);
      const list = priorLessonByTitle.get(key) ?? [];
      list.push(l);
      priorLessonByTitle.set(key, list);
    }

    const usedPriorLessonIds = new Set<number>();
    const lessonPairs: { priorLessonId: number; currentLessonId: number }[] = [];
    let allMatch = true;

    for (const curLesson of curModLessons) {
      let matchedPriorLesson: DiffLesson | undefined;
      if (curLesson.sourceLessonId != null) {
        matchedPriorLesson = priorLessonById.get(curLesson.sourceLessonId);
      } else {
        const candidates = priorLessonByTitle.get(
          normalizeTitle(curLesson.title),
        );
        if (candidates?.length === 1) {
          matchedPriorLesson = candidates[0];
        }
      }

      if (
        !matchedPriorLesson ||
        usedPriorLessonIds.has(matchedPriorLesson.id) ||
        lessonFingerprint(matchedPriorLesson) !== lessonFingerprint(curLesson)
      ) {
        allMatch = false;
        break;
      }

      usedPriorLessonIds.add(matchedPriorLesson.id);
      lessonPairs.push({
        priorLessonId: matchedPriorLesson.id,
        currentLessonId: curLesson.id,
      });
    }

    if (allMatch) {
      unchangedModules.set(curMod.id, {
        priorModuleId: matchedPriorMod.id,
        lessonPairs,
      });
    } else {
      changedModuleIds.add(curMod.id);
    }
  }

  return { unchangedModules, changedModuleIds };
}

export type PriorProgressRow = {
  lessonId: number;
  score: number | null;
  completedAt: Date;
};

export type CarryOverProgressInsert = {
  lessonId: number;
  score: number | null;
  completedAt: Date;
};

/**
 * Selects progress rows to insert into the current course for every unchanged
 * module that the user fully completed in the prior course.
 *
 * Mirrors `completedLessonIds` in course-score.ts: if the prior course was
 * completed, readings without a quiz count as completed even without an
 * explicit course_progress row (e.g. legacy WordPress completions).
 */
export function selectCarryOverProgress(params: {
  unchangedModules: Map<number, UnchangedModuleMatch>;
  priorLessons: Pick<DiffLesson, "id" | "quiz">[];
  priorProgress: PriorProgressRow[];
  priorCourseCompletedAt: Date | null;
}): CarryOverProgressInsert[] {
  const {
    unchangedModules,
    priorLessons,
    priorProgress,
    priorCourseCompletedAt,
  } = params;

  const priorLessonById = new Map(priorLessons.map((l) => [l.id, l]));
  const priorProgressByLessonId = new Map(
    priorProgress.map((p) => [p.lessonId, p]),
  );

  const inserts: CarryOverProgressInsert[] = [];

  for (const match of unchangedModules.values()) {
    if (match.lessonPairs.length === 0) continue;

    const moduleRows: CarryOverProgressInsert[] = [];
    let moduleComplete = true;

    for (const pair of match.lessonPairs) {
      const progress = priorProgressByLessonId.get(pair.priorLessonId);
      if (progress) {
        moduleRows.push({
          lessonId: pair.currentLessonId,
          score: progress.score,
          completedAt: progress.completedAt,
        });
        continue;
      }

      const priorLesson = priorLessonById.get(pair.priorLessonId);
      if (
        priorCourseCompletedAt &&
        priorLesson &&
        priorLesson.quiz.length === 0
      ) {
        moduleRows.push({
          lessonId: pair.currentLessonId,
          score: null,
          completedAt: priorCourseCompletedAt,
        });
        continue;
      }

      moduleComplete = false;
      break;
    }

    if (moduleComplete) {
      inserts.push(...moduleRows);
    }
  }

  return inserts;
}

/**
 * Loads prior and current modules/lessons and copies completed unchanged-module
 * progress into the current course for `userId`.
 */
export async function carryOverPriorProgress(
  tx: DbOrTx,
  params: {
    courseId: number;
    supersedesCourseId: number | null;
    userId: string;
  },
): Promise<number> {
  const { courseId, supersedesCourseId, userId } = params;
  if (!supersedesCourseId) return 0;

  const [priorEnrollment] = await tx
    .select({
      completedAt: courseEnrollments.completedAt,
    })
    .from(courseEnrollments)
    .where(
      and(
        eq(courseEnrollments.courseId, supersedesCourseId),
        eq(courseEnrollments.userId, userId),
      ),
    );
  if (!priorEnrollment) return 0;

  const [priorModules, priorLessons, currentModules, currentLessons, priorProgress] =
    await Promise.all([
      tx
        .select({
          id: courseModules.id,
          sourceModuleId: courseModules.sourceModuleId,
          title: courseModules.title,
        })
        .from(courseModules)
        .where(eq(courseModules.courseId, supersedesCourseId)),
      tx
        .select({
          id: courseLessons.id,
          moduleId: courseLessons.moduleId,
          sourceLessonId: courseLessons.sourceLessonId,
          title: courseLessons.title,
          content: courseLessons.content,
          videoUrl: courseLessons.videoUrl,
          quiz: courseLessons.quiz,
          passPercent: courseLessons.passPercent,
          quizQuestionCount: courseLessons.quizQuestionCount,
        })
        .from(courseLessons)
        .where(eq(courseLessons.courseId, supersedesCourseId)),
      tx
        .select({
          id: courseModules.id,
          sourceModuleId: courseModules.sourceModuleId,
          title: courseModules.title,
        })
        .from(courseModules)
        .where(eq(courseModules.courseId, courseId)),
      tx
        .select({
          id: courseLessons.id,
          moduleId: courseLessons.moduleId,
          sourceLessonId: courseLessons.sourceLessonId,
          title: courseLessons.title,
          content: courseLessons.content,
          videoUrl: courseLessons.videoUrl,
          quiz: courseLessons.quiz,
          passPercent: courseLessons.passPercent,
          quizQuestionCount: courseLessons.quizQuestionCount,
        })
        .from(courseLessons)
        .where(eq(courseLessons.courseId, courseId)),
      tx
        .select({
          lessonId: courseProgress.lessonId,
          score: courseProgress.score,
          completedAt: courseProgress.completedAt,
        })
        .from(courseProgress)
        .innerJoin(courseLessons, eq(courseLessons.id, courseProgress.lessonId))
        .where(
          and(
            eq(courseLessons.courseId, supersedesCourseId),
            eq(courseProgress.userId, userId),
          ),
        ),
    ]);

  const { unchangedModules } = diffCourseModules(
    { modules: priorModules, lessons: priorLessons },
    { modules: currentModules, lessons: currentLessons },
  );

  const inserts = selectCarryOverProgress({
    unchangedModules,
    priorLessons,
    priorProgress,
    priorCourseCompletedAt: priorEnrollment.completedAt,
  });

  if (inserts.length === 0) return 0;

  await tx
    .insert(courseProgress)
    .values(
      inserts.map((row) => ({
        lessonId: row.lessonId,
        userId,
        score: row.score,
        completedAt: row.completedAt,
      })),
    )
    .onConflictDoNothing();

  return inserts.length;
}

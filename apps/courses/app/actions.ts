"use server";
import { db } from "@workspace/db";
import {
  courses,
  courseLessons,
  courseModules,
  courseEnrollments,
  courseProgress,
  courseQuizAttempts,
} from "@workspace/db/schema";
import { and, asc, eq, isNull, ne, sql } from "drizzle-orm";
import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  ActionError,
  runAction,
  type ActionResult,
} from "@workspace/server/action";
import { requireViewer, requireManager } from "@/lib/auth";
import { cleanHtml, safeQuestionImage, safeUrl } from "@/lib/content";
import { gradeQuiz } from "@/lib/grading";
import {
  notifyCourseCompleted,
  notifyCoursePublished,
} from "@/lib/notifications";
import { verifyQuizSession } from "@/lib/quiz-session";
import { carryOverPriorProgress } from "@/lib/version-carryover";

const id = (data: FormData, field: string) =>
  z.coerce.number().int().positive().parse(data.get(field));
const text = (data: FormData, field: string, max = 200) =>
  z.string().trim().min(1).max(max).parse(data.get(field));
const questionSchema = z
  .object({
    id: z.string().min(1),
    prompt: z.string().min(1).max(5000),
    images: z
      .array(
        z.object({
          src: z
            .string()
            .max(2048)
            .refine((src) => !!safeQuestionImage(src)),
          alt: z.string().max(500),
        }),
      )
      .optional(),
    type: z.enum(["choice", "boolean", "text"]),
    options: z.array(z.string().min(1).max(2000)).max(30),
    answers: z.array(z.string().min(1).max(2000)).min(1).max(30),
    points: z.number().int().min(1).max(100),
  })
  .superRefine((q, ctx) => {
    if (
      q.type !== "text" &&
      (!q.options.length || q.answers.some((a) => !q.options.includes(a)))
    )
      ctx.addIssue({
        code: "custom",
        message: "Las respuestas deben existir en las opciones",
      });
  });

export async function saveCourse(
  _state: ActionResult | null,
  data: FormData,
): Promise<ActionResult> {
  return runAction(() => saveCourseData(data));
}

const optionalText = (data: FormData, field: string, max = 200) => {
  const raw = String(data.get(field) ?? "").trim();
  if (!raw) return null;
  if (raw.length > max) throw new ActionError("El texto es demasiado largo.");
  return raw;
};

async function saveCourseData(data: FormData) {
  const viewer = await requireManager();
  const seriesKeyRaw = optionalText(data, "seriesKey", 100)?.toLowerCase() ?? null;
  if (seriesKeyRaw && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(seriesKeyRaw))
    throw new ActionError(
      "La clave de serie solo admite letras minúsculas, números y guiones",
    );
  const values = {
    title: text(data, "title"),
    slug: text(data, "slug").toLowerCase(),
    description: cleanHtml(text(data, "description", 100000)),
    coverUrl: safeUrl(String(data.get("coverUrl") ?? "")),
    status: z
      .enum(["draft", "published", "archived"])
      .parse(data.get("status")),
    versionLabel: optionalText(data, "versionLabel", 50),
    seriesKey: seriesKeyRaw,
    updatedAt: new Date(),
  };
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(values.slug))
    throw new ActionError(
      "El enlace solo admite letras minúsculas, números y guiones",
    );
  let courseId: number;
  let wasPublished = false;
  if (data.get("courseId")) {
    courseId = id(data, "courseId");
    const [existing] = await db
      .select()
      .from(courses)
      .where(eq(courses.id, courseId));
    if (!existing) throw new ActionError("El curso ya no existe.");
    wasPublished = existing.status === "published";
    try {
      await db.transaction(async (tx) => {
        if (values.status === "published" && values.seriesKey) {
          await tx
            .update(courses)
            .set({ status: "archived", updatedAt: new Date() })
            .where(
              and(
                eq(courses.seriesKey, values.seriesKey),
                eq(courses.status, "published"),
                ne(courses.id, courseId),
              ),
            );
        }
        await tx.update(courses).set(values).where(eq(courses.id, courseId));
      });
    } catch {
      throw new ActionError("Ese enlace ya lo usa otro curso.");
    }
  } else {
    let created;
    try {
      created = await db.transaction(async (tx) => {
        if (values.status === "published" && values.seriesKey) {
          await tx
            .update(courses)
            .set({ status: "archived", updatedAt: new Date() })
            .where(
              and(
                eq(courses.seriesKey, values.seriesKey),
                eq(courses.status, "published"),
              ),
            );
        }
        const [inserted] = await tx
          .insert(courses)
          .values({ ...values, createdBy: viewer.id })
          .returning();
        return inserted;
      });
    } catch {
      throw new ActionError("Ese enlace ya lo usa otro curso.");
    }
    courseId = created!.id;
  }
  if (values.status === "published" && !wasPublished)
    await notifyCoursePublished({
      course: { id: courseId, slug: values.slug, title: values.title },
      actorId: viewer.id,
    });
  updateTag("courses");
  revalidatePath("/admin", "layout");
  redirect(`/admin/cursos/${courseId}?aviso=guardado`);
}

export async function createCourseVersion(
  _state: ActionResult | null,
  data: FormData,
): Promise<ActionResult> {
  return runAction(() => createCourseVersionData(data));
}

async function createCourseVersionData(data: FormData) {
  const viewer = await requireManager();
  const sourceCourseId = id(data, "sourceCourseId");
  const versionLabel = text(data, "versionLabel", 50);
  const slug = text(data, "slug", 200).toLowerCase();
  const customTitle = optionalText(data, "title", 200);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))
    throw new ActionError(
      "El enlace solo admite letras minúsculas, números y guiones",
    );

  let newCourseId: number;
  try {
    newCourseId = await db.transaction(async (tx) => {
      const [source] = await tx
        .select()
        .from(courses)
        .where(eq(courses.id, sourceCourseId));
      if (!source) throw new ActionError("El curso origen ya no existe.");

      const seriesKey = source.seriesKey ?? source.slug;
      if (!source.seriesKey) {
        await tx
          .update(courses)
          .set({ seriesKey, updatedAt: new Date() })
          .where(eq(courses.id, source.id));
      }

      const [maxRow] = await tx
        .select({
          maxVersion: sql<number>`coalesce(max(${courses.versionNumber}), 0)`,
        })
        .from(courses)
        .where(eq(courses.seriesKey, seriesKey));
      const nextVersionNumber = Number(maxRow?.maxVersion ?? 0) + 1;

      const [created] = await tx
        .insert(courses)
        .values({
          title: customTitle ?? source.title,
          slug,
          description: source.description,
          coverUrl: source.coverUrl,
          status: "draft",
          createdBy: viewer.id,
          seriesKey,
          versionLabel,
          versionNumber: nextVersionNumber,
          supersedesCourseId: source.id,
        })
        .returning({ id: courses.id });

      const sourceModules = await tx
        .select()
        .from(courseModules)
        .where(eq(courseModules.courseId, source.id))
        .orderBy(asc(courseModules.position), asc(courseModules.id));

      const moduleIdMap = new Map<number, number>();
      for (const mod of sourceModules) {
        const [insertedMod] = await tx
          .insert(courseModules)
          .values({
            courseId: created!.id,
            sourceModuleId: mod.id,
            title: mod.title,
            position: mod.position,
          })
          .returning({ id: courseModules.id });
        moduleIdMap.set(mod.id, insertedMod!.id);
      }

      const sourceLessons = await tx
        .select()
        .from(courseLessons)
        .where(eq(courseLessons.courseId, source.id))
        .orderBy(asc(courseLessons.position), asc(courseLessons.id));

      if (sourceLessons.length > 0) {
        await tx.insert(courseLessons).values(
          sourceLessons.map((lesson) => ({
            courseId: created!.id,
            moduleId:
              lesson.moduleId !== null
                ? (moduleIdMap.get(lesson.moduleId) ?? null)
                : null,
            sourceLessonId: lesson.id,
            title: lesson.title,
            content: lesson.content,
            videoUrl: lesson.videoUrl,
            position: lesson.position,
            quiz: lesson.quiz,
            passPercent: lesson.passPercent,
            quizQuestionCount: lesson.quizQuestionCount,
            requiresReview: lesson.requiresReview,
          })),
        );
      }

      return created!.id;
    });
  } catch (error) {
    if (error instanceof ActionError) throw error;
    throw new ActionError("Ese enlace ya lo usa otro curso.");
  }

  updateTag("courses");
  revalidatePath("/admin", "layout");
  redirect(`/admin/cursos/${newCourseId}?aviso=version-creada`);
}

export async function saveModule(
  _state: ActionResult | null,
  data: FormData,
): Promise<ActionResult> {
  return runAction(() => saveModuleData(data));
}

async function saveModuleData(data: FormData): Promise<ActionResult> {
  await requireManager();
  const courseId = id(data, "courseId");
  const values = {
    courseId,
    title: text(data, "title"),
    position: z.coerce.number().int().min(0).parse(data.get("position")),
  };
  if (data.get("moduleId"))
    await db
      .update(courseModules)
      .set(values)
      .where(
        and(
          eq(courseModules.id, id(data, "moduleId")),
          eq(courseModules.courseId, courseId),
        ),
      );
  else await db.insert(courseModules).values(values);
  updateTag("courses");
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Módulo guardado." };
}

export async function saveLesson(
  _state: ActionResult | null,
  data: FormData,
): Promise<ActionResult> {
  return runAction(() => saveLessonData(data));
}

async function saveLessonData(data: FormData) {
  await requireManager();
  const courseId = id(data, "courseId");
  const rawModuleId = data.get("moduleId");
  const moduleId =
    rawModuleId && rawModuleId !== "none" ? id(data, "moduleId") : null;
  if (moduleId) {
    const [module] = await db
      .select()
      .from(courseModules)
      .where(
        and(
          eq(courseModules.id, moduleId),
          eq(courseModules.courseId, courseId),
        ),
      );
    if (!module) throw new ActionError("Elige un módulo de este curso.");
  }
  const quiz = z
    .array(questionSchema)
    .max(100)
    .parse(JSON.parse(String(data.get("quiz") || "[]")));
  if (new Set(quiz.map((q) => q.id)).size !== quiz.length)
    throw new ActionError("Las preguntas deben tener identificadores únicos.");
  const values = {
    courseId,
    moduleId,
    title: text(data, "title"),
    content: cleanHtml(String(data.get("content") ?? "").slice(0, 250000)),
    videoUrl: safeUrl(String(data.get("videoUrl") ?? "")),
    position: z.coerce.number().int().min(0).parse(data.get("position")),
    quiz,
    passPercent: z.coerce
      .number()
      .int()
      .min(0)
      .max(100)
      .parse(data.get("passPercent")),
    quizQuestionCount: z.coerce
      .number()
      .int()
      .min(0)
      .max(100)
      .parse(data.get("quizQuestionCount")),
    requiresReview: false,
  };
  if (data.get("lessonId"))
    await db
      .update(courseLessons)
      .set(values)
      .where(
        and(
          eq(courseLessons.id, id(data, "lessonId")),
          eq(courseLessons.courseId, courseId),
        ),
      );
  else await db.insert(courseLessons).values(values);
  updateTag("courses");
  revalidatePath("/admin", "layout");
  redirect(`/admin/cursos/${courseId}?aviso=leccion-guardada`);
}

export async function enroll(
  _state: ActionResult | null,
  data: FormData,
): Promise<ActionResult> {
  return runAction(() => enrollData(data));
}

async function enrollData(data: FormData) {
  const viewer = await requireViewer();
  const courseId = id(data, "courseId");
  const [course] = await db
    .select()
    .from(courses)
    .where(and(eq(courses.id, courseId), eq(courses.status, "published")));
  if (!course) throw new ActionError("Este curso ya no está disponible.");
  let justCompleted = false;
  await db.transaction(async (tx) => {
    await tx
      .insert(courseEnrollments)
      .values({ courseId, userId: viewer.id })
      .onConflictDoNothing();
    const carriedOver = await carryOverPriorProgress(tx, {
      courseId: course.id,
      supersedesCourseId: course.supersedesCourseId,
      userId: viewer.id,
    });
    if (carriedOver > 0) {
      const completed = await tx.execute(
        sql`update course_enrollment set completed_at = now() where course_id = ${course.id} and user_id = ${viewer.id} and completed_at is null and exists (select 1 from course_lesson l where l.course_id = ${course.id}) and not exists (select 1 from course_lesson l where l.course_id = ${course.id} and not exists (select 1 from course_progress p where p.lesson_id = l.id and p.user_id = ${viewer.id})) returning course_id`,
      );
      justCompleted = completed.length > 0;
    }
  });
  if (justCompleted) {
    await notifyCourseCompleted({ course, recipientId: viewer.id });
    const { issueCertificate } = await import("@/lib/certificates");
    await issueCertificate(course.id, viewer.id);
  }
  revalidatePath("/", "layout");
  redirect(`/cursos/${course.slug}`);
}

export async function completeLesson(
  _state: ActionResult | null,
  data: FormData,
): Promise<ActionResult> {
  return runAction(() => completeLessonData(data));
}

async function completeLessonData(data: FormData) {
  const viewer = await requireViewer();
  const lessonId = id(data, "lessonId");
  const [row] = await db
    .select({ lesson: courseLessons, course: courses })
    .from(courseLessons)
    .innerJoin(courses, eq(courses.id, courseLessons.courseId))
    .where(
      and(eq(courseLessons.id, lessonId), eq(courses.status, "published")),
    );
  if (!row || row.lesson.requiresReview)
    throw new ActionError("Esta lección ya no está disponible.");
  const { lesson, course } = row;
  let score: number | null = null;
  let passed = true;
  let justCompleted = false;
  await db.transaction(async (tx) => {
    const [enrollment] = await tx
      .select()
      .from(courseEnrollments)
      .where(
        and(
          eq(courseEnrollments.courseId, course.id),
          eq(courseEnrollments.userId, viewer.id),
        ),
      )
      .for("update");
    if (!enrollment)
      throw new ActionError("Inscríbete al curso antes de guardar progreso.");
    if (lesson.quiz.length) {
      let selected;
      try {
        selected = verifyQuizSession(
          String(data.get("quizToken") ?? ""),
          lesson.quiz,
          lesson.quizQuestionCount,
          lessonId,
          viewer.id,
        );
      } catch {
        throw new ActionError(
          "La evaluación cambió o expiró. Recarga la lección e inténtalo de nuevo.",
        );
      }
      const answers: Record<string, string[]> = Object.fromEntries(
        selected.map((q) => [
          q.id,
          data.getAll(`question-${q.id}`).map(String),
        ]),
      );
      score = gradeQuiz(selected, answers);
      passed = score >= lesson.passPercent;
      await tx
        .insert(courseQuizAttempts)
        .values({ lessonId, userId: viewer.id, answers, score, passed });
    }
    if (passed) {
      const progress = tx
        .insert(courseProgress)
        .values({ lessonId, userId: viewer.id, score });
      // Imported progress can mark an exam done without a grade.
      await (score === null
        ? progress.onConflictDoNothing()
        : progress.onConflictDoUpdate({
            target: [courseProgress.lessonId, courseProgress.userId],
            set: { score },
            where: isNull(courseProgress.score),
          }));
      const completed = await tx.execute(
        sql`update course_enrollment set completed_at = now() where course_id = ${course.id} and user_id = ${viewer.id} and completed_at is null and not exists (select 1 from course_lesson l where l.course_id = ${course.id} and not exists (select 1 from course_progress p where p.lesson_id = l.id and p.user_id = ${viewer.id})) returning course_id`,
      );
      justCompleted = completed.length > 0;
    }
  });
  if (justCompleted)
    await notifyCourseCompleted({ course, recipientId: viewer.id });
  if (passed) {
    const { issueCertificate } = await import("@/lib/certificates");
    await issueCertificate(course.id, viewer.id);
  }
  revalidatePath("/", "layout");
  redirect(
    `/cursos/${course.slug}/lecciones/${lesson.id}?${passed ? "completada=1" : "reintentar=1"}${score !== null ? `&nota=${score}` : ""}`,
  );
}

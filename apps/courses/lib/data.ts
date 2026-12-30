import { db } from "@workspace/db";
import {
  courses,
  courseModules,
  courseLessons,
  courseEnrollments,
  courseProgress,
} from "@workspace/db/schema";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { notFound } from "next/navigation";
import { calculateCourseScore } from "./course-score";

export async function getCatalog() {
  "use cache";
  cacheLife("hours");
  cacheTag("courses");

  return db
    .select({
      course: courses,
      count: sql<number>`count(${courseLessons.id})::int`,
    })
    .from(courses)
    .leftJoin(courseLessons, eq(courseLessons.courseId, courses.id))
    .where(eq(courses.status, "published"))
    .groupBy(courses.id)
    .orderBy(asc(courses.id));
}

async function withCurriculum(course: typeof courses.$inferSelect) {
  const modules = await db
    .select()
    .from(courseModules)
    .where(eq(courseModules.courseId, course.id))
    .orderBy(asc(courseModules.position));
  const lessons = await db
    .select()
    .from(courseLessons)
    .where(eq(courseLessons.courseId, course.id))
    .orderBy(asc(courseLessons.position));
  return { ...course, modules, lessons };
}

async function loadCourse(
  slug: string,
  visibility: "published" | "published_or_archived" | "all",
) {
  const statusFilter =
    visibility === "all"
      ? undefined
      : visibility === "published_or_archived"
        ? inArray(courses.status, ["published", "archived"])
        : eq(courses.status, "published");
  const [course] = await db
    .select()
    .from(courses)
    .where(and(eq(courses.slug, slug), statusFilter));
  if (!course) return null;
  return withCurriculum(course);
}

async function loadCourseById(id: number) {
  const [course] = await db.select().from(courses).where(eq(courses.id, id));
  if (!course) return null;
  return withCurriculum(course);
}

async function getPublishedCourse(slug: string) {
  "use cache";
  cacheLife("hours");
  cacheTag("courses");

  return loadCourse(slug, "published");
}

async function findCourse(
  slug: string,
  manager = false,
  allowArchived = false,
) {
  if (manager) return loadCourse(slug, "all");
  const published = await getPublishedCourse(slug);
  if (published) return published;
  if (allowArchived) return loadCourse(slug, "published_or_archived");
  return null;
}

export async function getCourse(
  slug: string,
  manager = false,
  allowArchived = false,
) {
  const course = await findCourse(slug, manager, allowArchived);
  if (!course) notFound();
  return course;
}

export async function getCourseById(id: number) {
  const course = await loadCourseById(id);
  if (!course) notFound();
  return course;
}

export async function getPublishedCoursesBySeries(seriesKeys: string[]) {
  const uniqueKeys = [...new Set(seriesKeys)];
  if (uniqueKeys.length === 0)
    return new Map<string, typeof courses.$inferSelect>();
  const rows = await db
    .select()
    .from(courses)
    .where(
      and(
        inArray(courses.seriesKey, uniqueKeys),
        eq(courses.status, "published"),
      ),
    );
  return new Map(
    rows
      .filter((row): row is typeof row & { seriesKey: string } =>
        Boolean(row.seriesKey),
      )
      .map((row) => [row.seriesKey, row]),
  );
}
export async function getProgress(courseId: number, userId: string) {
  const [enrollment] = await db
    .select()
    .from(courseEnrollments)
    .where(
      and(
        eq(courseEnrollments.courseId, courseId),
        eq(courseEnrollments.userId, userId),
      ),
    );
  const progress = await db
    .select({ lessonId: courseProgress.lessonId, score: courseProgress.score })
    .from(courseProgress)
    .innerJoin(courseLessons, eq(courseProgress.lessonId, courseLessons.id))
    .where(
      and(
        eq(courseProgress.userId, userId),
        eq(courseLessons.courseId, courseId),
      ),
    );
  const lessons = await db
    .select({ id: courseLessons.id, quiz: courseLessons.quiz })
    .from(courseLessons)
    .where(eq(courseLessons.courseId, courseId));
  const result =
    enrollment?.certificate ?? calculateCourseScore(lessons, progress);
  return { enrollment, progress, result };
}

import Link from "next/link";
import { db } from "@workspace/db";
import { courses } from "@workspace/db/schema";
import { and, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { requireManager } from "@/lib/auth";
import { getCourseById } from "@/lib/data";
import { courseHeadingTitle, courseStatusLabel } from "@/lib/course-version";
import { LessonEditor } from "@/components/lesson-editor";
import {
  Callout,
  PageHeading,
  Pill,
  panelClass,
  textLinkClass,
} from "@/components/ui";

export default async function EditLesson({
  params,
}: {
  params: Promise<{ id: string; lessonId: string }>;
}) {
  await requireManager();
  const { id, lessonId } = await params;
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId < 1) notFound();
  const course = await getCourseById(numericId);
  const lesson = course.lessons.find((l) => l.id === Number(lessonId));
  if (lessonId !== "nueva" && !lesson) notFound();
  const [publishedSibling] = course.seriesKey
    ? await db
        .select({
          id: courses.id,
          versionLabel: courses.versionLabel,
        })
        .from(courses)
        .where(
          and(
            eq(courses.seriesKey, course.seriesKey),
            eq(courses.status, "published"),
          ),
        )
    : [];
  return (
    <section className="ams-container max-w-295 py-12">
      <div className="mb-6 text-[13px] text-ams-navy/60">
        <Link
          prefetch={false}
          href={`/admin/cursos/${course.id}`}
          className="hover:text-ams-red"
        >
          {courseHeadingTitle(course)}
        </Link>{" "}
        / {lesson ? "Editar lección" : "Nueva lección"}
      </div>
      {course.status === "archived" && (
        <Callout tone="error">
          Estás editando una lección de una versión archivada
          {course.versionLabel ? ` (${course.versionLabel})` : ""}. Los cambios
          aquí no actualizan la versión publicada
          {publishedSibling && publishedSibling.id !== course.id
            ? publishedSibling.versionLabel
              ? ` (${publishedSibling.versionLabel})`
              : ""
            : ""}
          .
          {publishedSibling && publishedSibling.id !== course.id && (
            <>
              {" "}
              <Link
                prefetch={false}
                href={`/admin/cursos/${publishedSibling.id}`}
                className={textLinkClass}
              >
                Ir a la versión publicada →
              </Link>
            </>
          )}
        </Callout>
      )}
      <div className={panelClass}>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          {course.versionLabel && <Pill>{course.versionLabel}</Pill>}
          <Pill tone={course.status === "published" ? "success" : "neutral"}>
            {courseStatusLabel(course.status)}
          </Pill>
        </div>
        <PageHeading className="mb-6">
          {lesson ? lesson.title : "Agregar lección"}
        </PageHeading>
        <LessonEditor
          courseId={course.id}
          modules={course.modules}
          lesson={lesson}
          position={course.lessons.length}
        />
      </div>
    </section>
  );
}

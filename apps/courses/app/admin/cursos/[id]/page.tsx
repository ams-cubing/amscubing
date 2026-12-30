import Link from "next/link";
import { db } from "@workspace/db";
import {
  courses,
  courseEnrollments,
  courseModules,
  courseProgress,
  courseLessons,
  user,
} from "@workspace/db/schema";
import { eq, desc, inArray } from "drizzle-orm";
import { notFound } from "next/navigation";
import { requireManager } from "@/lib/auth";
import { getCourseById } from "@/lib/data";
import { courseHeadingTitle, courseStatusLabel } from "@/lib/course-version";
import { CourseEditor } from "@/components/course-editor";
import { ActionForm } from "@workspace/ui/components/action-form";
import { Button } from "@workspace/ui/components/button";
import { SearchParamToast } from "@workspace/ui/components/search-param-toast";
import { Suspense } from "react";
import { Input } from "@workspace/ui/components/input";
import { AmsField } from "@workspace/ui/components/ams-field";
import { cn } from "@workspace/ui/lib/utils";
import { Submit } from "@/components/submit";
import {
  Callout,
  PageHeading,
  Pill,
  panelClass,
  smallClass,
  tdClass,
  textLinkClass,
  thClass,
} from "@/components/ui";
import { createCourseVersion, saveModule } from "@/app/actions";
import { calculateCourseScore, formatCourseScore } from "@/lib/course-score";
import { diffCourseModules } from "@/lib/version-carryover";

const sectionTitleClass = "ams-heading mb-5 text-2xl font-bold";
const detailsClass = "border-b border-ams-navy/10 py-3.5";
const summaryClass = "cursor-pointer font-bold";

export default async function EditCourse({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireManager();
  const { id } = await params;
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId < 1) notFound();
  const course = await getCourseById(numericId);
  const moduleDiff = course.supersedesCourseId
    ? await (async () => {
        const [priorModules, priorLessons] = await Promise.all([
          db
            .select({
              id: courseModules.id,
              sourceModuleId: courseModules.sourceModuleId,
              title: courseModules.title,
            })
            .from(courseModules)
            .where(eq(courseModules.courseId, course.supersedesCourseId!)),
          db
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
            .where(eq(courseLessons.courseId, course.supersedesCourseId!)),
        ]);
        return diffCourseModules(
          { modules: priorModules, lessons: priorLessons },
          { modules: course.modules, lessons: course.lessons },
        );
      })()
    : null;
  const students = await db
    .select({
      name: user.name,
      userId: user.id,
      certificate: courseEnrollments.certificate,
      enrolledAt: courseEnrollments.enrolledAt,
      completedAt: courseEnrollments.completedAt,
    })
    .from(courseEnrollments)
    .innerJoin(user, eq(user.id, courseEnrollments.userId))
    .where(eq(courseEnrollments.courseId, course.id))
    .orderBy(desc(courseEnrollments.enrolledAt));
  const progress = await db
    .select({
      userId: courseProgress.userId,
      lessonId: courseProgress.lessonId,
      score: courseProgress.score,
    })
    .from(courseProgress)
    .innerJoin(courseLessons, eq(courseProgress.lessonId, courseLessons.id))
    .where(eq(courseLessons.courseId, course.id));

  const siblingVersions = course.seriesKey
    ? await db
        .select({
          id: courses.id,
          slug: courses.slug,
          title: courses.title,
          status: courses.status,
          versionLabel: courses.versionLabel,
          versionNumber: courses.versionNumber,
        })
        .from(courses)
        .where(eq(courses.seriesKey, course.seriesKey))
        .orderBy(desc(courses.versionNumber), desc(courses.id))
    : [];
  const publishedSibling = siblingVersions.find(
    (v) => v.status === "published" && v.id !== course.id,
  );

  const otherVersionIds = siblingVersions
    .filter((v) => v.id !== course.id)
    .map((v) => v.id);

  type VersionComplianceRow = {
    userId: string;
    name: string;
    wcaId: string | null;
    email: string;
    status: "current_completed" | "current_in_progress" | "needs_renewal";
    latestVersionLabel: string;
    completedAt: Date | null;
  };

  let complianceRows: VersionComplianceRow[] = [];
  if (otherVersionIds.length > 0) {
    const versionById = new Map(siblingVersions.map((v) => [v.id, v]));
    const allSeriesEnrollments = await db
      .select({
        userId: user.id,
        name: user.name,
        wcaId: user.wcaId,
        email: user.email,
        courseId: courseEnrollments.courseId,
        completedAt: courseEnrollments.completedAt,
      })
      .from(courseEnrollments)
      .innerJoin(user, eq(user.id, courseEnrollments.userId))
      .where(
        inArray(
          courseEnrollments.courseId,
          siblingVersions.map((v) => v.id),
        ),
      );

    const byUser = new Map<
      string,
      {
        name: string;
        wcaId: string | null;
        email: string;
        currentEnrolled: boolean;
        currentCompletedAt: Date | null;
        bestPriorCompleted: {
          versionNumber: number;
          label: string;
          completedAt: Date;
        } | null;
      }
    >();

    for (const row of allSeriesEnrollments) {
      let entry = byUser.get(row.userId);
      if (!entry) {
        entry = {
          name: row.name,
          wcaId: row.wcaId,
          email: row.email,
          currentEnrolled: false,
          currentCompletedAt: null,
          bestPriorCompleted: null,
        };
        byUser.set(row.userId, entry);
      }
      if (row.courseId === course.id) {
        entry.currentEnrolled = true;
        if (row.completedAt) entry.currentCompletedAt = row.completedAt;
      } else if (row.completedAt) {
        const ver = versionById.get(row.courseId);
        const verNum = ver?.versionNumber ?? 0;
        const label = ver?.versionLabel ?? `v${verNum}`;
        if (
          !entry.bestPriorCompleted ||
          verNum > entry.bestPriorCompleted.versionNumber
        ) {
          entry.bestPriorCompleted = {
            versionNumber: verNum,
            label,
            completedAt: row.completedAt,
          };
        }
      }
    }

    const currentLabel = course.versionLabel ?? `v${course.versionNumber}`;
    for (const [userId, entry] of byUser) {
      if (entry.currentCompletedAt) {
        complianceRows.push({
          userId,
          name: entry.name,
          wcaId: entry.wcaId,
          email: entry.email,
          status: "current_completed",
          latestVersionLabel: currentLabel,
          completedAt: entry.currentCompletedAt,
        });
      } else if (entry.bestPriorCompleted) {
        complianceRows.push({
          userId,
          name: entry.name,
          wcaId: entry.wcaId,
          email: entry.email,
          status: "needs_renewal",
          latestVersionLabel: entry.bestPriorCompleted.label,
          completedAt: entry.bestPriorCompleted.completedAt,
        });
      } else if (entry.currentEnrolled) {
        complianceRows.push({
          userId,
          name: entry.name,
          wcaId: entry.wcaId,
          email: entry.email,
          status: "current_in_progress",
          latestVersionLabel: currentLabel,
          completedAt: null,
        });
      }
    }

    const order: Record<VersionComplianceRow["status"], number> = {
      needs_renewal: 0,
      current_in_progress: 1,
      current_completed: 2,
    };
    complianceRows.sort(
      (a, b) =>
        order[a.status] - order[b.status] || a.name.localeCompare(b.name),
    );
  }
  const moduleFields = (title?: string, position?: number) => (
    <div className="grid gap-x-4.5 sm:grid-cols-2">
      <AmsField label="Nombre">
        <Input name="title" required defaultValue={title} />
      </AmsField>
      <AmsField label="Orden">
        <Input
          type="number"
          min={0}
          name="position"
          required
          defaultValue={position}
        />
      </AmsField>
    </div>
  );
  return (
    <section className="ams-container max-w-295 py-12">
      <Suspense fallback={null}>
        <SearchParamToast
          param="aviso"
          messages={{
            guardado: "Curso guardado.",
            "leccion-guardada": "Lección guardada.",
            "version-creada": "Nueva versión creada en borrador.",
          }}
        />
      </Suspense>
      <div className="mb-6 text-[13px] text-ams-navy/60">
        <Link href="/admin" className="hover:text-ams-red">
          Administrar
        </Link>{" "}
        / {courseHeadingTitle(course)}
      </div>
      <div className="mb-7 flex flex-col items-start justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            {course.versionLabel && <Pill>{course.versionLabel}</Pill>}
            <Pill tone={course.status === "published" ? "success" : "neutral"}>
              {courseStatusLabel(course.status)}
            </Pill>
          </div>
          <PageHeading>{course.title}</PageHeading>
        </div>
        <Button asChild variant="outline">
          <Link prefetch={false} href={`/cursos/${course.slug}`}>
            Vista previa ↗
          </Link>
        </Button>
      </div>
      {course.status === "archived" && (
        <Callout tone="error">
          Estás editando una versión archivada
          {course.versionLabel ? ` (${course.versionLabel})` : ""}. Los cambios
          aquí no actualizan la versión publicada
          {publishedSibling?.versionLabel
            ? ` (${publishedSibling.versionLabel})`
            : ""}
          .
          {publishedSibling && (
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
      <div className="grid gap-5.5">
        <section className={panelClass}>
          <h2 className={sectionTitleClass}>Información del curso</h2>
          <CourseEditor course={course} />
        </section>
        <section className={panelClass}>
          <h2 className={sectionTitleClass}>Versiones del curso</h2>
          {siblingVersions.length > 0 && (
            <ul className="mb-5 divide-y divide-ams-navy/10">
              {siblingVersions.map((v) => (
                <li
                  key={v.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm"
                >
                  <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-0.5">
                    {v.id === course.id ? (
                      <strong className="font-semibold">
                        {v.versionLabel ?? `v${v.versionNumber}`} · {v.title}
                      </strong>
                    ) : (
                      <Link
                        prefetch={false}
                        href={`/admin/cursos/${v.id}`}
                        className="hover:text-ams-red"
                      >
                        {v.versionLabel ?? `v${v.versionNumber}`} · {v.title}
                      </Link>
                    )}
                    <span className={cn(smallClass, "break-all")}>
                      /{v.slug}
                    </span>
                  </div>
                  <Pill tone={v.status === "published" ? "success" : "neutral"}>
                    {v.status === "published"
                      ? "Publicado"
                      : v.status === "draft"
                        ? "Borrador"
                        : "Archivado"}
                  </Pill>
                </li>
              ))}
            </ul>
          )}
          <details className={detailsClass}>
            <summary className={summaryClass}>
              + Crear nueva versión a partir de este curso
            </summary>
            <p className={cn(smallClass, "mt-2")}>
              Clona los módulos, lecciones y cuestionarios en un borrador nuevo.
              Al publicar la nueva versión, la versión publicada anterior de la
              misma serie se archivará automáticamente conservando historial y
              certificados.
            </p>
            <ActionForm action={createCourseVersion} className="pt-4">
              <input type="hidden" name="sourceCourseId" value={course.id} />
              <div className="grid gap-x-4.5 sm:grid-cols-2">
                <AmsField label="Etiqueta de la nueva versión">
                  <Input
                    name="versionLabel"
                    required
                    maxLength={50}
                    placeholder="2027"
                  />
                </AmsField>
                <AmsField label="Enlace (slug) de la nueva versión">
                  <Input
                    name="slug"
                    required
                    maxLength={200}
                    pattern="[a-z0-9]+(-[a-z0-9]+)*"
                    placeholder={`${course.slug}-2027`}
                  />
                </AmsField>
              </div>
              <AmsField label="Nombre del curso (opcional, deja vacío para conservar el actual)">
                <Input
                  name="title"
                  maxLength={200}
                  defaultValue={course.title}
                />
              </AmsField>
              <Submit>Clonar como borrador</Submit>
            </ActionForm>
          </details>
        </section>
        <section className={panelClass}>
          <h2 className={sectionTitleClass}>Módulos</h2>
          {course.modules.map((m) => (
            <details key={m.id} className={detailsClass}>
              <summary
                className={cn(
                  summaryClass,
                  "flex flex-wrap items-center gap-2",
                )}
              >
                <span>
                  {m.position + 1}. {m.title}
                </span>
                {moduleDiff && (
                  <Pill
                    tone={
                      moduleDiff.unchangedModules.has(m.id)
                        ? "success"
                        : "neutral"
                    }
                  >
                    {moduleDiff.unchangedModules.has(m.id)
                      ? "Sin cambios (conserva avance)"
                      : "Modificado (requiere volver a cursar)"}
                  </Pill>
                )}
              </summary>
              <ActionForm action={saveModule} className="pt-4">
                <input type="hidden" name="courseId" value={course.id} />
                <input type="hidden" name="moduleId" value={m.id} />
                {moduleFields(m.title, m.position)}
                <Submit>Guardar módulo</Submit>
              </ActionForm>
            </details>
          ))}
          <details className={cn(detailsClass, "mt-6")}>
            <summary className={summaryClass}>+ Agregar módulo</summary>
            <ActionForm action={saveModule} className="pt-4">
              <input type="hidden" name="courseId" value={course.id} />
              {moduleFields(undefined, course.modules.length)}
              <Submit>Agregar módulo</Submit>
            </ActionForm>
          </details>
        </section>
        <section className={panelClass}>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
            <h2 className="ams-heading text-2xl font-bold">Lecciones</h2>
            <Button asChild variant="destructive">
              <Link
                prefetch={false}
                href={`/admin/cursos/${course.id}/lecciones/nueva`}
              >
                + Agregar lección
              </Link>
            </Button>
          </div>
          <ul>
            {course.lessons.map((l) => (
              <li key={l.id}>
                <Link
                  prefetch={false}
                  className="flex flex-wrap items-center gap-x-3 gap-y-0.5 border-b border-ams-navy/5 py-3 text-sm hover:text-ams-red"
                  href={`/admin/cursos/${course.id}/lecciones/${l.id}`}
                >
                  <span className="shrink-0 text-ams-navy/60">
                    {l.position + 1}.
                  </span>
                  <span className="min-w-0 flex-1 wrap-break-word">
                    {l.title}
                  </span>
                  <span className={cn(smallClass, "shrink-0")}>
                    {l.quiz.length ? `${l.quiz.length} preguntas` : "Lectura"}
                    {l.requiresReview ? " · Revisar" : ""}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
        <section className={cn(panelClass, "overflow-x-auto")}>
          <h2 className={sectionTitleClass}>Alumnos con cuenta AMS</h2>
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr>
                <th className={thClass}>Alumno</th>
                <th className={thClass}>Inscripción</th>
                <th className={thClass}>Estado</th>
                <th className={thClass}>Puntuación</th>
              </tr>
            </thead>
            <tbody>
              {students.map((s, i) => (
                <tr key={i}>
                  <td className={cn(tdClass, "min-w-40 whitespace-normal")}>
                    {s.name}
                  </td>
                  <td className={tdClass}>
                    {s.enrolledAt.toLocaleDateString("es-MX")}
                  </td>
                  <td className={tdClass}>
                    {s.completedAt ? "Completado" : "En progreso"}
                  </td>
                  <td className={tdClass}>
                    {s.completedAt
                      ? formatCourseScore(
                          s.certificate ??
                            calculateCourseScore(
                              course.lessons,
                              progress.filter((p) => p.userId === s.userId),
                            ),
                        )
                      : "Pendiente"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!students.length && (
            <p className={cn(smallClass, "mt-4")}>
              El historial de WordPress se vinculará cuando cada alumno inicie
              sesión con AMS o WCA.
            </p>
          )}
        </section>
        {complianceRows.length > 0 && (
          <section className={cn(panelClass, "overflow-x-auto")}>
            <h2 className={sectionTitleClass}>
              Seguimiento de versiones ({course.seriesKey})
            </h2>
            <p className={cn(smallClass, "mb-4")}>
              {
                complianceRows.filter((r) => r.status === "current_completed")
                  .length
              }{" "}
              con esta versión ·{" "}
              {
                complianceRows.filter((r) => r.status === "needs_renewal")
                  .length
              }{" "}
              requieren actualizar ·{" "}
              {
                complianceRows.filter((r) => r.status === "current_in_progress")
                  .length
              }{" "}
              en progreso
            </p>
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr>
                  <th className={thClass}>Alumno</th>
                  <th className={thClass}>WCA ID</th>
                  <th className={thClass}>Estado</th>
                  <th className={thClass}>Última versión completada</th>
                </tr>
              </thead>
              <tbody>
                {complianceRows.map((row) => (
                  <tr key={row.userId}>
                    <td className={cn(tdClass, "min-w-40 whitespace-normal")}>
                      {row.name}
                    </td>
                    <td className={tdClass}>{row.wcaId ?? "—"}</td>
                    <td className={tdClass}>
                      <Pill
                        tone={
                          row.status === "current_completed"
                            ? "success"
                            : "neutral"
                        }
                      >
                        {row.status === "current_completed"
                          ? "Actualizado"
                          : row.status === "needs_renewal"
                            ? "Requiere actualizar"
                            : "En progreso"}
                      </Pill>
                    </td>
                    <td className={tdClass}>
                      {row.completedAt
                        ? `${row.latestVersionLabel} (${row.completedAt.toLocaleDateString("es-MX")})`
                        : "Pendiente"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}
      </div>
    </section>
  );
}

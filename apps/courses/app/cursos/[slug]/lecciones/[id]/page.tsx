import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ActionForm } from "@workspace/ui/components/action-form";
import { Button } from "@workspace/ui/components/button";
import {
  CheckboxGroup,
  CheckboxGroupItem,
  CheckboxGroupList,
} from "@workspace/ui/components/checkbox-group";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import {
  RadioGroup,
  RadioGroupItem,
} from "@workspace/ui/components/radio-group";
import { AmsField } from "@workspace/ui/components/ams-field";
import { cn } from "@workspace/ui/lib/utils";
import { requireViewer } from "@/lib/auth";
import {
  getCourse,
  getProgress,
  getPublishedCoursesBySeries,
} from "@/lib/data";
import {
  archivedCourseRedirectSlug,
  courseHeadingTitle,
} from "@/lib/course-version";
import { cleanHtml, safeQuestionImage } from "@/lib/content";
import { Curriculum } from "@/components/curriculum";
import { Submit } from "@/components/submit";
import {
  Callout,
  Eyebrow,
  PageHeading,
  panelClass,
  proseClass,
  smallClass,
  textLinkClass,
} from "@/components/ui";
import { createQuizSession } from "@/lib/quiz-session";
import { completedLessonIds } from "@/lib/course-score";
import { completeLesson } from "@/app/actions";

export default async function LessonPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string; id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { slug, id } = await params;
  const viewer = await requireViewer(`/cursos/${slug}/lecciones/${id}`);
  const course = await getCourse(slug, viewer.canManage, true);
  const p = await getProgress(course.id, viewer.id);
  const published =
    course.status === "archived" && course.seriesKey
      ? (await getPublishedCoursesBySeries([course.seriesKey])).get(
          course.seriesKey,
        )
      : undefined;
  const redirectSlug = archivedCourseRedirectSlug({
    canManage: viewer.canManage,
    enrolled: !!p.enrollment,
    status: course.status,
    currentId: course.id,
    published,
  });
  if (redirectSlug) redirect(`/cursos/${redirectSlug}`);
  if (course.status !== "published" && !viewer.canManage && !p.enrollment) {
    notFound();
  }
  const lesson = course.lessons.find((l) => l.id === Number(id));
  if (!lesson) notFound();
  const query = await searchParams;
  if (!p.enrollment && !viewer.canManage)
    return (
      <section className="ams-container max-w-295 py-12">
        <div className={panelClass}>
          <PageHeading className="mb-4">Inscríbete para empezar</PageHeading>
          <p className="mb-5">
            El curso guarda tu progreso y tus evaluaciones.
          </p>
          <Button asChild variant="destructive">
            <Link prefetch={false} href={`/cursos/${slug}`}>
              Ir al curso
            </Link>
          </Button>
        </div>
      </section>
    );
  const done = completedLessonIds(
    course.lessons,
    p.progress,
    !!p.enrollment?.completedAt,
  );
  const position = course.lessons.findIndex((l) => l.id === lesson.id);
  const next = course.lessons[position + 1];
  const previous = course.lessons[position - 1];
  const lastScore = p.progress.find((p) => p.lessonId === lesson.id)?.score;
  const quizSession = createQuizSession(
    lesson.quiz,
    lesson.quizQuestionCount,
    lesson.id,
    viewer.id,
  );
  return (
    <section className="ams-container max-w-295 py-12">
      <div className="mb-6 text-[13px] text-ams-navy/60">
        <Link href="/mis-cursos" className="hover:text-ams-red">
          Mi aprendizaje
        </Link>{" "}
        /{" "}
        <Link
          prefetch={false}
          href={`/cursos/${slug}`}
          className="hover:text-ams-red"
        >
          {courseHeadingTitle(course)}
        </Link>
      </div>
      <div className="grid grid-cols-1 items-start gap-7.5 lg:grid-cols-[290px_minmax(0,1fr)]">
        <aside
          className={cn(
            panelClass,
            "min-w-0 py-4 sm:py-5 lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:overflow-auto lg:py-8",
          )}
        >
          <details className="group lg:hidden">
            <summary className="ams-heading flex cursor-pointer list-none items-center justify-between gap-3 font-bold [&::-webkit-details-marker]:hidden">
              <span className="min-w-0">
                Lecciones{" "}
                <span className="font-normal text-ams-navy/60">
                  ({done.length}/{course.lessons.length})
                </span>
              </span>
              <span
                aria-hidden
                className="shrink-0 text-ams-red transition-transform group-open:rotate-180"
              >
                ▾
              </span>
            </summary>
            <Curriculum
              slug={slug}
              modules={course.modules}
              lessons={course.lessons}
              completed={done}
              active={lesson.id}
              canRead
              compact
            />
          </details>
          <div className="hidden lg:block">
            <h2 className="ams-heading text-lg font-bold">
              {courseHeadingTitle(course)}
            </h2>
            <p className={smallClass}>
              {done.length} / {course.lessons.length} completadas
            </p>
            <Curriculum
              slug={slug}
              modules={course.modules}
              lessons={course.lessons}
              completed={done}
              active={lesson.id}
              canRead
              compact
            />
          </div>
        </aside>
        <article className={cn(panelClass, "min-w-0")}>
          <Eyebrow>
            Lección {position + 1} de {course.lessons.length}
          </Eyebrow>
          <PageHeading className="mb-6">{lesson.title}</PageHeading>
          {done.includes(lesson.id) && (
            <Callout tone="success">
              ✓ Lección completada
              {lastScore !== null && lastScore !== undefined
                ? ` · Calificación: ${lastScore}%`
                : ""}
            </Callout>
          )}
          {query.reintentar && (
            <Callout tone="error" role="status">
              Aún no alcanzas el {lesson.passPercent}% necesario. Revisa el
              material y vuelve a intentarlo.
            </Callout>
          )}
          {lesson.requiresReview && (
            <Callout>
              Esta evaluación está en revisión por el equipo AMS.
            </Callout>
          )}
          <div
            className={proseClass}
            dangerouslySetInnerHTML={{ __html: cleanHtml(lesson.content) }}
          />
          {lesson.videoUrl && (
            <p className="mt-4">
              <a
                className={textLinkClass}
                href={lesson.videoUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                Ver video de la lección ↗
              </a>
            </p>
          )}
          {!lesson.requiresReview && p.enrollment && (
            <ActionForm
              action={completeLesson}
              className="mt-8 border-t border-ams-navy/10 pt-7"
            >
              <input type="hidden" name="lessonId" value={lesson.id} />
              <input type="hidden" name="quizToken" value={quizSession.token} />
              {lesson.quiz.length > 0 && (
                <>
                  <h2 className="ams-heading mb-2 text-2xl font-bold">
                    Comprueba lo que aprendiste
                  </h2>
                  <p className={cn(smallClass, "mb-5")}>
                    Necesitas {lesson.passPercent}% para aprobar. Puedes volver
                    a intentarlo.
                  </p>
                  {quizSession.questions.map((q, i) => (
                    <fieldset
                      key={q.id}
                      className="mb-4.5 min-w-0 rounded-2xl border border-ams-navy/10 p-4 sm:p-5"
                    >
                      <legend className="max-w-full px-1.5 font-bold wrap-anywhere">
                        {i + 1}. {q.prompt.replace(/<[^>]*>/g, "")}
                      </legend>
                      {q.images?.map((image, index) => {
                        const src = safeQuestionImage(image.src);
                        return (
                          src && (
                            <img
                              className="my-3 block h-auto max-w-[min(100%,36rem)]"
                              key={src}
                              src={src}
                              alt={
                                image.alt ||
                                `Imagen de referencia ${index + 1} de la pregunta ${i + 1}`
                              }
                              loading="lazy"
                            />
                          )
                        );
                      })}
                      {q.type === "text" ? (
                        <AmsField label="Tu respuesta" className="mb-0">
                          <Input name={`question-${q.id}`} required />
                        </AmsField>
                      ) : q.answers.length > 1 ? (
                        <CheckboxGroup
                          aria-label={q.prompt.replace(/<[^>]*>/g, "")}
                        >
                          <CheckboxGroupList className="gap-0">
                            {q.options.map((option, j) => (
                              <CheckboxGroupItem
                                key={j}
                                name={`question-${q.id}`}
                                value={option}
                                className="mt-2.5"
                              >
                                <span className="min-w-0 py-2 wrap-anywhere">
                                  {option}
                                </span>
                              </CheckboxGroupItem>
                            ))}
                          </CheckboxGroupList>
                        </CheckboxGroup>
                      ) : (
                        <RadioGroup
                          name={`question-${q.id}`}
                          required
                          className="gap-0"
                        >
                          {q.options.map((option, j) => (
                            <div
                              className="flex items-start gap-2.5 py-2"
                              key={j}
                            >
                              <RadioGroupItem
                                id={`question-${q.id}-${j}`}
                                value={option}
                                className="mt-0.5"
                              />
                              <Label
                                htmlFor={`question-${q.id}-${j}`}
                                className="min-w-0 cursor-pointer leading-snug font-normal wrap-anywhere"
                              >
                                {option}
                              </Label>
                            </div>
                          ))}
                        </RadioGroup>
                      )}
                    </fieldset>
                  ))}
                </>
              )}
              <Submit>
                {lesson.quiz.length
                  ? "Enviar evaluación"
                  : done.includes(lesson.id)
                    ? "Guardar y continuar"
                    : "Marcar como completada"}
              </Submit>
            </ActionForm>
          )}
          {!p.enrollment && (
            <p className={cn(smallClass, "mt-6")}>
              Vista previa del equipo AMS. Inscríbete para registrar tu avance.
            </p>
          )}
          <div className="mt-8 flex justify-between gap-4 border-t border-ams-navy/10 pt-5">
            {previous ? (
              <Link
                prefetch={false}
                className={textLinkClass}
                href={`/cursos/${slug}/lecciones/${previous.id}`}
              >
                ← Anterior
              </Link>
            ) : (
              <span />
            )}
            {next ? (
              <Link
                prefetch={false}
                className={textLinkClass}
                href={`/cursos/${slug}/lecciones/${next.id}`}
              >
                Siguiente →
              </Link>
            ) : (
              <Link
                prefetch={false}
                className={textLinkClass}
                href={`/cursos/${slug}`}
              >
                Volver al curso →
              </Link>
            )}
          </div>
        </article>
      </div>
    </section>
  );
}

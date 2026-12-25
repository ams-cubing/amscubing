"use client";
import { useState } from "react";
import { GripVertical, ImagePlus, RefreshCw, Trash2 } from "lucide-react";
import type { CourseQuestion } from "@workspace/db/schema";
import { Button } from "@workspace/ui/components/button";
import { Checkbox } from "@workspace/ui/components/checkbox";
import { Input } from "@workspace/ui/components/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select";
import { AmsField } from "@workspace/ui/components/ams-field";
import {
  Sortable,
  SortableContent,
  SortableItem,
  SortableItemHandle,
} from "@workspace/ui/components/sortable";
import { useImageUpload } from "@/lib/use-image-upload";
import { ImagePickerButton } from "./image-picker";
import { smallClass, textLinkClass } from "./ui";

type QuestionImage = NonNullable<CourseQuestion["images"]>[number];

export function QuizEditor({ initial = [] }: { initial?: CourseQuestion[] }) {
  const [questions, setQuestions] = useState(initial);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const { upload } = useImageUpload();
  function update(index: number, changes: Partial<CourseQuestion>) {
    setQuestions((current) =>
      current.map((q, i) => (i === index ? { ...q, ...changes } : q)),
    );
  }
  function updateImages(
    id: string,
    change: (images: QuestionImage[]) => QuestionImage[],
  ) {
    setQuestions((current) =>
      current.map((q) => {
        if (q.id !== id) return q;
        const { images, ...rest } = q;
        const next = change(images ?? []);
        return next.length ? { ...rest, images: next } : rest;
      }),
    );
  }
  async function pickImage(id: string, file: File, replaceIndex?: number) {
    setUploadingId(id);
    const src = await upload(file);
    setUploadingId(null);
    if (!src) return;
    updateImages(id, (images) =>
      replaceIndex === undefined
        ? [...images, { src, alt: "" }]
        : images.map((image, k) =>
            k === replaceIndex ? { ...image, src } : image,
          ),
    );
  }
  return (
    <div className="mt-8 border-t border-ams-navy/10 pt-7">
      <input type="hidden" name="quiz" value={JSON.stringify(questions)} />
      <h3 className="ams-heading mb-2 text-xl font-bold">Evaluación</h3>
      <p className={`${smallClass} mb-5`}>
        Agrega preguntas y marca las respuestas correctas. Sin preguntas, la
        lección se completa al marcarla como leída.
      </p>
      <Sortable
        value={questions}
        onValueChange={setQuestions}
        getItemValue={(question) => question.id}
      >
        <SortableContent>
          {questions.map((q, i) => (
            <SortableItem
              value={q.id}
              className="mb-4.5 rounded-2xl border border-ams-navy/10 bg-ams-soft p-5"
              key={q.id}
            >
              <div className="mb-2 flex justify-end">
                <SortableItemHandle asChild>
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`Mover pregunta ${i + 1}`}
                  >
                    <GripVertical />
                  </Button>
                </SortableItemHandle>
              </div>
              <div className="grid gap-x-4.5 sm:grid-cols-2">
                <AmsField label={`Pregunta ${i + 1}`}>
                  <Input
                    value={q.prompt}
                    required
                    onChange={(e) => update(i, { prompt: e.target.value })}
                  />{" "}
                </AmsField>
                <AmsField label="Tipo">
                  <Select
                    value={q.type}
                    onValueChange={(value) =>
                      update(i, {
                        type: value as CourseQuestion["type"],
                        options:
                          value === "boolean"
                            ? ["Verdadero", "Falso"]
                            : value === "text"
                              ? []
                              : ["Opción 1", "Opción 2"],
                        answers: [],
                      })
                    }
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="choice">
                        Selección de respuestas
                      </SelectItem>
                      <SelectItem value="boolean">Verdadero o falso</SelectItem>
                      <SelectItem value="text">Respuesta corta</SelectItem>
                    </SelectContent>
                  </Select>{" "}
                </AmsField>
              </div>
              <div className="mb-5">
                {q.images?.map((image, k) => (
                  <div
                    key={`${image.src}-${k}`}
                    className="mb-3 flex flex-col gap-4 rounded-xl border border-ams-navy/10 bg-white p-3 sm:flex-row sm:items-start"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- uploaded or legacy question image */}
                    <img
                      src={image.src}
                      alt={image.alt || `Imagen de la pregunta ${i + 1}`}
                      className="max-h-56 w-auto max-w-full self-center rounded-lg object-contain sm:max-w-64"
                    />
                    <div className="min-w-0 flex-1">
                      <AmsField label="Descripción de la imagen (opcional)">
                        <Input
                          value={image.alt}
                          maxLength={500}
                          placeholder="Ej. Competidor con una pieza fuera de lugar"
                          onChange={(e) =>
                            updateImages(q.id, (images) =>
                              images.map((img, n) =>
                                n === k ? { ...img, alt: e.target.value } : img,
                              ),
                            )
                          }
                        />
                      </AmsField>
                      <div className="flex flex-wrap gap-2">
                        <ImagePickerButton
                          variant="outline"
                          size="sm"
                          disabled={uploadingId === q.id}
                          onPick={(file) => pickImage(q.id, file, k)}
                        >
                          <RefreshCw />
                          Reemplazar
                        </ImagePickerButton>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="text-ams-red"
                          onClick={() =>
                            updateImages(q.id, (images) =>
                              images.filter((_, n) => n !== k),
                            )
                          }
                        >
                          <Trash2 />
                          Quitar imagen
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
                <ImagePickerButton
                  variant="outline"
                  size="sm"
                  disabled={uploadingId === q.id}
                  onPick={(file) => pickImage(q.id, file)}
                >
                  <ImagePlus />
                  {uploadingId === q.id
                    ? "Subiendo imagen…"
                    : q.images?.length
                      ? "Agregar otra imagen"
                      : "Agregar imagen"}
                </ImagePickerButton>
              </div>
              {q.type === "text" ? (
                <AmsField label="Respuesta correcta">
                  <Input
                    value={q.answers[0] ?? ""}
                    required
                    onChange={(e) => update(i, { answers: [e.target.value] })}
                  />{" "}
                </AmsField>
              ) : (
                <>
                  <p className={`${smallClass} mb-2`}>
                    Selecciona todas las opciones correctas:
                  </p>
                  {q.options.map((option, j) => (
                    <div className="mb-2.5 flex items-center gap-2.5" key={j}>
                      <Checkbox
                        aria-label={`Opción ${j + 1} correcta`}
                        checked={q.answers.includes(option)}
                        onCheckedChange={(checked) =>
                          update(i, {
                            answers:
                              checked === true
                                ? [...q.answers, option]
                                : q.answers.filter((a) => a !== option),
                          })
                        }
                      />
                      <Input
                        aria-label={`Texto opción ${j + 1}`}
                        type="text"
                        value={option}
                        required
                        onChange={(e) =>
                          update(i, {
                            options: q.options.map((o, k) =>
                              k === j ? e.target.value : o,
                            ),
                            answers: q.answers.map((a) =>
                              a === option ? e.target.value : a,
                            ),
                          })
                        }
                      />
                    </div>
                  ))}
                  {q.type === "choice" && (
                    <Button
                      variant="outline"
                      size="sm"
                      type="button"
                      onClick={() =>
                        update(i, {
                          options: [
                            ...q.options,
                            `Opción ${q.options.length + 1}`,
                          ],
                        })
                      }
                    >
                      Agregar opción
                    </Button>
                  )}
                </>
              )}
              <div className="mt-5 grid items-end gap-x-4.5 sm:grid-cols-2">
                <AmsField label="Puntos">
                  <Input
                    type="number"
                    min="1"
                    max="100"
                    value={q.points}
                    onChange={(e) =>
                      update(i, { points: Number(e.target.value) })
                    }
                  />{" "}
                </AmsField>
                <div className="mb-4">
                  <Button
                    type="button"
                    variant="link"
                    className={`${textLinkClass} min-h-0 px-0 py-0`}
                    onClick={() =>
                      setQuestions((current) =>
                        current.filter((_, j) => j !== i),
                      )
                    }
                  >
                    Quitar pregunta
                  </Button>
                </div>
              </div>
            </SortableItem>
          ))}
        </SortableContent>
      </Sortable>
      <Button
        variant="outline"
        type="button"
        onClick={() =>
          setQuestions((current) => [
            ...current,
            {
              id: crypto.randomUUID(),
              prompt: "",
              type: "choice",
              options: ["Opción 1", "Opción 2"],
              answers: [],
              points: 1,
            },
          ])
        }
      >
        + Agregar pregunta
      </Button>
    </div>
  );
}

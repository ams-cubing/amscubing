"use client";
import { useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import type { BlogSection, BlogBlock, blogPosts } from "@workspace/db/schema";
import { toast } from "sonner";
import { ActionForm } from "@workspace/ui/components/action-form";
import { AmsField } from "@workspace/ui/components/ams-field";
import { AmsFileUpload } from "@workspace/ui/components/ams-file-upload";
import { Button } from "@workspace/ui/components/button";
import { Checkbox } from "@workspace/ui/components/checkbox";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select";
import {
  Sortable,
  SortableContent,
  SortableItem,
  SortableItemHandle,
} from "@workspace/ui/components/sortable";
import { Textarea } from "@workspace/ui/components/textarea";
import { cn } from "@workspace/ui/lib/utils";
import { brandColors, slugify } from "@/lib/content";
import {
  Sections,
  sectionClass,
  sectionColumnsClass,
  sectionToneClass,
} from "./sections";
import { ColorSwatch } from "@workspace/ui/components/color-swatch";
import { RichText } from "./rich-text";
import { savePost } from "@/app/actions";
import { useUploadThing } from "@/lib/uploadthing-client";
const labels: Record<BlogBlock["type"], string> = {
  heading: "Título",
  text: "Texto",
  image: "Imagen",
  quote: "Cita",
  video: "Video",
  button: "Botón",
  divider: "Separador",
  html: "Contenido importado",
};
const toolButtonClass =
  "min-h-9 min-w-9 rounded-md border-ams-navy/15 bg-white px-2 font-normal text-ams-navy shadow-none hover:bg-ams-soft hover:text-ams-navy sm:min-h-8 sm:min-w-0";
const blockAdderClass =
  "border-ams-navy/20 bg-white font-normal text-ams-navy shadow-none hover:bg-ams-soft hover:text-ams-navy";
const dragHandleClass =
  "rounded-full px-2 py-1 font-bold hover:bg-white focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none";
const colorLabels = {
  white: "Blanco",
  soft: "Gris claro",
  navy: "Azul AMS",
  red: "Rojo AMS",
  green: "Verde AMS",
  orange: "Naranja AMS",
};
function newBlock(type: BlogBlock["type"]): BlogBlock {
  return {
    id: crypto.randomUUID(),
    type,
    text: "",
    ...(type === "heading" ? { level: 2 as const } : {}),
  };
}
function newSection(): BlogSection {
  return {
    id: crypto.randomUUID(),
    background: "white",
    columns: 1,
    blocks: [newBlock("text")],
  };
}
function Submit() {
  const { pending } = useFormStatus();
  return (
    <Button variant="destructive" disabled={pending}>
      {pending ? "Guardando…" : "Guardar entrada"}
    </Button>
  );
}
export function Editor({ post }: { post?: typeof blogPosts.$inferSelect }) {
  const [sections, setSections] = useState<BlogSection[]>(post?.sections ?? []);
  const [preview, setPreview] = useState(false);
  const [title, setTitle] = useState(post?.title ?? "");
  const [slug, setSlug] = useState(post?.slug ?? "");
  const [busy, setBusy] = useState(false);
  const uploadProgress = useRef<((progress: number) => void) | null>(null);
  const { startUpload } = useUploadThing("blogImage", {
    onUploadProgress: (progress) => uploadProgress.current?.(progress),
  });
  const updateSection = (id: string, patch: Partial<BlogSection>) =>
    setSections((ss) => ss.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  const updateBlock = (sid: string, id: string, patch: Partial<BlogBlock>) =>
    setSections((ss) =>
      ss.map((s) =>
        s.id === sid
          ? {
              ...s,
              blocks: s.blocks.map((b) =>
                b.id === id ? { ...b, ...patch } : b,
              ),
            }
          : s,
      ),
    );
  async function upload(
    file: File,
    onProgress: (progress: number) => void,
    sid?: string,
    bid?: string,
  ) {
    setBusy(true);
    uploadProgress.current = onProgress;
    try {
      const [uploaded] = (await startUpload([file])) ?? [];
      const url = uploaded?.serverData.url;
      if (!url) throw new Error("No se pudo cargar");
      if (sid && bid) updateBlock(sid, bid, { url });
      else {
        const input = document.querySelector<HTMLInputElement>(
          'input[name="coverUrl"]',
        );
        if (input) input.value = url;
      }
    } finally {
      uploadProgress.current = null;
      setBusy(false);
    }
  }
  function template(type: "guide" | "story") {
    const intro = newSection();
    intro.blocks = [
      {
        ...newBlock("heading"),
        text:
          type === "guide" ? "Antes de comenzar" : "Una historia de comunidad",
      },
      {
        ...newBlock("text"),
        text: "Escribe aquí la introducción de tu entrada.",
      },
    ];
    const middle = newSection();
    middle.background = "soft";
    middle.columns = 2;
    middle.blocks = [
      {
        ...newBlock("heading"),
        text: type === "guide" ? "Paso a paso" : "Lo que aprendimos",
      },
      { ...newBlock("text"), text: "Comparte las ideas principales." },
    ];
    setSections((ss) => [...ss, intro, middle]);
  }
  return (
    <ActionForm action={savePost}>
      <input type="hidden" name="id" value={post?.id ?? ""} />
      <input type="hidden" name="revision" value={post?.revision ?? 0} />
      <input type="hidden" name="sections" value={JSON.stringify(sections)} />
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="ams-display mb-2 text-4xl leading-[1.08]">
            {post ? "Editar entrada" : "Nueva entrada"}
          </h1>
          <p className="text-[13px] text-ams-navy/60">
            Arrastra las secciones y bloques desde su asa (⠿) para reordenarlos;
            con el teclado, enfoca el asa y usa espacio y las flechas.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Button
            type="button"
            variant="brand"
            onClick={() => setPreview(!preview)}
          >
            {preview ? "Volver al editor" : "Vista previa"}
          </Button>
          <Submit />
        </div>
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="order-last rounded-3xl bg-white p-5 sm:p-8 lg:sticky lg:top-4 lg:order-none">
          <AmsField label="Título">
            <Input
              required
              name="title"
              maxLength={200}
              minLength={3}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
              }}
            />
          </AmsField>
          <AmsField label="Enlace / slug">
            <Input
              required
              name="slug"
              value={slug || slugify(title)}
              onChange={(e) => setSlug(e.target.value)}
              pattern="[a-z0-9]+(-[a-z0-9]+)*"
            />
            <Button
              type="button"
              size="sm"
              variant="brand"
              className="mt-2"
              onClick={() => setSlug(slugify(title))}
            >
              Usar título
            </Button>
          </AmsField>
          <AmsField label="Resumen">
            <Textarea
              name="excerpt"
              defaultValue={post?.excerpt}
              maxLength={1000}
              className="min-h-28"
            />
          </AmsField>
          <AmsField label="Portada (URL)">
            <Input name="coverUrl" defaultValue={post?.coverUrl ?? ""} />
          </AmsField>
          <ImageUpload
            label="Subir portada"
            disabled={busy}
            onUpload={(file, onProgress) => upload(file, onProgress)}
          />
          <AmsField label="Categorías · separadas por coma">
            <Input
              name="categories"
              defaultValue={post?.categories.join(", ")}
            />
          </AmsField>
          <AmsField label="Etiquetas · separadas por coma">
            <Input name="tags" defaultValue={post?.tags.join(", ")} />
          </AmsField>
          <AmsField label="Estado">
            <Select name="status" defaultValue={post?.status ?? "draft"}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="draft">Borrador</SelectItem>
                <SelectItem value="published">Publicada</SelectItem>
                <SelectItem value="archived">Archivada</SelectItem>
              </SelectContent>
            </Select>
          </AmsField>
          <div className="mb-4 flex items-center gap-2">
            <Checkbox
              id="commentsEnabled"
              name="commentsEnabled"
              defaultChecked={post?.commentsEnabled ?? true}
            />
            <Label htmlFor="commentsEnabled" className="font-semibold">
              Permitir comentarios
            </Label>
          </div>
          <p className="text-[13px] text-ams-navy/60">
            La tipografía y los colores son los oficiales de AMS. El editor
            controla el contenido y su distribución.
          </p>
        </aside>
        <div className="min-w-0">
          {preview ? (
            <>
              <p className="ams-heading mb-6 text-xs font-bold">
                VISTA PREVIA DEL CONTENIDO
              </p>
              <Sections sections={sections} />
            </>
          ) : (
            <>
              <Sortable
                value={sections}
                onValueChange={setSections}
                getItemValue={(section) => section.id}
              >
                <SortableContent>
                  {sections.map((s, si) => (
                    <SortableItem
                      value={s.id}
                      className="mb-6 border border-ams-navy/20 bg-white"
                      key={s.id}
                    >
                      <div className="flex flex-wrap items-center gap-2 bg-ams-soft p-3.5 text-xs text-ams-navy sm:gap-2.5">
                        <SortableItemHandle
                          className={dragHandleClass}
                          aria-label={`Arrastrar sección ${si + 1}`}
                        >
                          ⠿ Sección {si + 1}
                        </SortableItemHandle>
                        <div className="flex gap-1.5">
                          {Object.entries(brandColors).map(([key, color]) => (
                            <ColorSwatch
                              key={key}
                              asChild
                              color={color}
                              className="p-0 sm:size-6 aria-pressed:outline-2 aria-pressed:outline-offset-2 aria-pressed:outline-ams-red"
                            >
                              <button
                                type="button"
                                title={
                                  colorLabels[key as keyof typeof colorLabels]
                                }
                                aria-label={`Fondo ${colorLabels[key as keyof typeof colorLabels]}`}
                                aria-pressed={s.background === key}
                                onClick={() =>
                                  updateSection(s.id, {
                                    background:
                                      key as BlogSection["background"],
                                  })
                                }
                              />
                            </ColorSwatch>
                          ))}
                        </div>
                        <Select
                          value={String(s.columns)}
                          onValueChange={(value) =>
                            updateSection(s.id, {
                              columns: Number(value) as 1 | 2 | 3,
                            })
                          }
                        >
                          <SelectTrigger
                            size="sm"
                            aria-label={`Columnas sección ${si + 1}`}
                            className="max-w-45 text-xs md:text-xs"
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="1">Una columna</SelectItem>
                            <SelectItem value="2">Dos columnas</SelectItem>
                            <SelectItem value="3">Tres columnas</SelectItem>
                          </SelectContent>
                        </Select>
                        <div className="flex gap-1.5">
                          <Button
                            variant="outline"
                            size="sm"
                            type="button"
                            className={toolButtonClass}
                            onClick={() =>
                              setSections((ss) =>
                                ss.filter((x) => x.id !== s.id),
                              )
                            }
                          >
                            Quitar sección
                          </Button>
                        </div>
                      </div>
                      <div
                        className={cn(
                          sectionClass,
                          sectionToneClass[s.background],
                        )}
                      >
                        <Sortable
                          value={s.blocks}
                          onValueChange={(blocks) =>
                            updateSection(s.id, { blocks })
                          }
                          getItemValue={(block) => block.id}
                          orientation="mixed"
                        >
                          <SortableContent
                            className={cn(
                              "grid gap-6",
                              sectionColumnsClass[s.columns],
                            )}
                          >
                            {s.blocks.map((b) => (
                              <SortableItem
                                value={b.id}
                                className="mb-4 min-w-0 border border-dashed border-ams-navy/20 bg-white p-4 text-ams-navy focus-within:outline-2 focus-within:outline-ams-red"
                                key={b.id}
                              >
                                <div className="mb-3 flex flex-wrap justify-between gap-2.5 text-xs">
                                  <SortableItemHandle
                                    className={dragHandleClass}
                                    aria-label={`Arrastrar bloque ${labels[b.type]}`}
                                  >
                                    ⠿ {labels[b.type]}
                                  </SortableItemHandle>
                                  <div className="flex gap-1.5">
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      type="button"
                                      className={toolButtonClass}
                                      onClick={() =>
                                        updateSection(s.id, {
                                          blocks: s.blocks.filter(
                                            (x) => x.id !== b.id,
                                          ),
                                        })
                                      }
                                    >
                                      Quitar
                                    </Button>
                                  </div>
                                </div>
                                {b.type !== "divider" && (
                                  <AmsField
                                    label={
                                      b.type === "image"
                                        ? "Texto alternativo"
                                        : b.type === "video"
                                          ? "Título del video"
                                          : "Contenido"
                                    }
                                  >
                                    {b.type === "html" ? (
                                      <RichText
                                        value={b.text}
                                        onChange={(text) =>
                                          updateBlock(s.id, b.id, { text })
                                        }
                                      />
                                    ) : (
                                      <Textarea
                                        value={b.text}
                                        className="min-h-28 bg-white font-normal"
                                        onChange={(e) =>
                                          updateBlock(s.id, b.id, {
                                            text: e.target.value,
                                          })
                                        }
                                      />
                                    )}
                                  </AmsField>
                                )}
                                {b.type === "heading" && (
                                  <Select
                                    value={String(b.level ?? 2)}
                                    onValueChange={(value) =>
                                      updateBlock(s.id, b.id, {
                                        level: Number(value) as 2 | 3,
                                      })
                                    }
                                  >
                                    <SelectTrigger
                                      aria-label="Nivel de título"
                                      className="w-full"
                                    >
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      <SelectItem value="2">
                                        Título de sección
                                      </SelectItem>
                                      <SelectItem value="3">
                                        Subtítulo
                                      </SelectItem>
                                    </SelectContent>
                                  </Select>
                                )}
                                {["image", "video", "button"].includes(
                                  b.type,
                                ) && (
                                  <AmsField
                                    label={
                                      b.type === "video"
                                        ? "URL de YouTube o Vimeo"
                                        : "URL"
                                    }
                                  >
                                    <Input
                                      value={b.url ?? ""}
                                      className="bg-white"
                                      onChange={(e) =>
                                        updateBlock(s.id, b.id, {
                                          url: e.target.value,
                                        })
                                      }
                                    />
                                  </AmsField>
                                )}
                                {b.type === "image" && (
                                  <div>
                                    <ImageUpload
                                      label="Subir imagen"
                                      disabled={busy}
                                      onUpload={(file, onProgress) =>
                                        upload(file, onProgress, s.id, b.id)
                                      }
                                    />
                                    {b.url && (
                                      <>
                                        {/* eslint-disable-next-line @next/next/no-img-element -- preview of any pasted URL */}
                                        <img
                                          src={b.url}
                                          alt={b.text}
                                          className="mt-3 h-auto max-w-full rounded-sm"
                                        />
                                      </>
                                    )}
                                  </div>
                                )}
                                {["image", "quote"].includes(b.type) && (
                                  <AmsField
                                    label={
                                      b.type === "quote"
                                        ? "Autoría"
                                        : "Pie de imagen"
                                    }
                                  >
                                    <Input
                                      value={b.caption ?? ""}
                                      className="bg-white"
                                      onChange={(e) =>
                                        updateBlock(s.id, b.id, {
                                          caption: e.target.value,
                                        })
                                      }
                                    />
                                  </AmsField>
                                )}
                              </SortableItem>
                            ))}
                          </SortableContent>
                        </Sortable>
                        <div className="flex flex-wrap gap-2">
                          {(Object.keys(labels) as BlogBlock["type"][])
                            .filter((t) => t !== "html")
                            .map((type) => (
                              <Button
                                variant="outline"
                                size="sm"
                                type="button"
                                key={type}
                                className={blockAdderClass}
                                onClick={() =>
                                  updateSection(s.id, {
                                    blocks: [...s.blocks, newBlock(type)],
                                  })
                                }
                              >
                                + {labels[type]}
                              </Button>
                            ))}
                        </div>
                      </div>
                    </SortableItem>
                  ))}
                </SortableContent>
              </Sortable>
              <div className="flex flex-wrap gap-2 rounded-3xl bg-white p-5 sm:p-8">
                <Button
                  variant="outline"
                  size="sm"
                  type="button"
                  className={blockAdderClass}
                  onClick={() => setSections((ss) => [...ss, newSection()])}
                >
                  + Sección
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  type="button"
                  className={blockAdderClass}
                  onClick={() => template("guide")}
                >
                  + Plantilla de guía
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  type="button"
                  className={blockAdderClass}
                  onClick={() => template("story")}
                >
                  + Plantilla de historia
                </Button>
              </div>
            </>
          )}
        </div>
      </div>
      <div className="sticky bottom-0 z-20 -mx-4 mt-6 flex justify-end gap-1.5 border-t border-ams-navy/10 bg-white/95 px-4 py-3 backdrop-blur lg:hidden">
        <Button
          type="button"
          variant="brand"
          onClick={() => setPreview(!preview)}
        >
          {preview ? "Volver al editor" : "Vista previa"}
        </Button>
        <Submit />
      </div>
    </ActionForm>
  );
}

function ImageUpload({
  label,
  disabled,
  onUpload,
}: {
  label: string;
  disabled?: boolean;
  onUpload: (
    file: File,
    onProgress: (progress: number) => void,
  ) => Promise<void>;
}) {
  const [files, setFiles] = useState<File[]>([]);
  return (
    <div className="mb-4">
      <p className="mb-2 text-sm font-semibold">{label}</p>
      <AmsFileUpload
        value={files}
        onValueChange={setFiles}
        accept="image/jpeg,image/png,image/webp"
        maxSize={8 * 1024 * 1024}
        disabled={disabled}
        label={label}
        hint="JPG, PNG o WebP, hasta 8 MB"
        triggerLabel="Elegir imagen"
        onFileReject={(_, message) => toast.error(message)}
        onUpload={async ([file], { onProgress, onSuccess, onError }) => {
          if (!file) return;
          try {
            await onUpload(file, (progress) => onProgress(file, progress));
            onSuccess(file);
            setFiles([]);
          } catch (error) {
            const failure =
              error instanceof Error ? error : new Error("Error de carga");
            onError(file, failure);
            toast.error(failure.message);
          }
        }}
      />
    </div>
  );
}

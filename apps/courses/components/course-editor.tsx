import { ActionForm } from "@workspace/ui/components/action-form";
import { saveCourse } from "@/app/actions";
import { Input } from "@workspace/ui/components/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select";
import { AmsField } from "@workspace/ui/components/ams-field";
import { RichTextEditor } from "./rich-text-editor";
import { Submit } from "./submit";
import type { courses } from "@workspace/db/schema";

export function CourseEditor({
  course,
}: {
  course?: typeof courses.$inferSelect;
}) {
  return (
    <ActionForm action={saveCourse}>
      {course && <input type="hidden" name="courseId" value={course.id} />}
      <div className="grid gap-x-4.5 sm:grid-cols-2">
        <AmsField label="Nombre del curso">
          <Input
            name="title"
            required
            maxLength={200}
            defaultValue={course?.title}
          />{" "}
        </AmsField>
        <AmsField label="Enlace del curso">
          <Input
            name="slug"
            required
            maxLength={200}
            pattern="[a-z0-9]+(-[a-z0-9]+)*"
            placeholder="capacitacion-de-staff"
            defaultValue={course?.slug}
          />{" "}
        </AmsField>
      </div>
      <AmsField as="div" label="Descripción">
        <RichTextEditor
          name="description"
          label="Descripción del curso"
          defaultValue={course?.description ?? ""}
          minHeightClass="min-h-40"
        />
      </AmsField>
      <div className="grid gap-x-4.5 sm:grid-cols-2">
        <AmsField label="Imagen de portada (URL)">
          <Input
            name="coverUrl"
            type="url"
            defaultValue={course?.coverUrl ?? ""}
          />{" "}
        </AmsField>
        <AmsField label="Disponibilidad">
          <Select name="status" defaultValue={course?.status ?? "draft"}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="draft">Borrador</SelectItem>
              <SelectItem value="published">Publicado</SelectItem>
              <SelectItem value="archived">Archivado</SelectItem>
            </SelectContent>
          </Select>{" "}
        </AmsField>
      </div>
      <div className="grid gap-x-4.5 sm:grid-cols-2">
        <AmsField label="Etiqueta de versión (opcional)">
          <Input
            name="versionLabel"
            maxLength={50}
            placeholder="2026, 2027, v2..."
            defaultValue={course?.versionLabel ?? ""}
          />{" "}
        </AmsField>
        <AmsField label="Clave de serie (opcional)">
          <Input
            name="seriesKey"
            maxLength={100}
            pattern="[a-z0-9]+(-[a-z0-9]+)*"
            placeholder="staff"
            defaultValue={course?.seriesKey ?? ""}
          />{" "}
        </AmsField>
      </div>
      <Submit>Guardar curso</Submit>
    </ActionForm>
  );
}

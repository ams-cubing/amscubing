import { FileText } from "lucide-react";
import type { EquipmentTypeDocumentLink } from "@workspace/db/equipment";

export function TypeDocumentLinks({
  documents,
}: {
  documents: readonly EquipmentTypeDocumentLink[];
}) {
  if (documents.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
      {documents.map((document) => (
        <li key={document.id}>
          <a
            href={document.url}
            target="_blank"
            rel="noreferrer"
            className="text-primary inline-flex items-center gap-1 underline-offset-2 hover:underline"
          >
            <FileText className="size-3.5" aria-hidden />
            {document.name}
          </a>
        </li>
      ))}
    </ul>
  );
}

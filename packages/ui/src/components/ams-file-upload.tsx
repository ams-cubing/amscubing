"use client";

import { Upload, X } from "lucide-react";
import type * as React from "react";

import { Button } from "@workspace/ui/components/button";
import {
  FileUpload,
  FileUploadDropzone,
  FileUploadItem,
  FileUploadItemDelete,
  FileUploadItemMetadata,
  FileUploadItemPreview,
  FileUploadItemProgress,
  FileUploadList,
  FileUploadTrigger,
} from "@workspace/ui/components/file-upload";
import { cn } from "@workspace/ui/lib/utils";

type FileUploadRootProps = React.ComponentProps<typeof FileUpload>;

export function AmsFileUpload({
  hint,
  triggerLabel = "Elegir archivo",
  dropLabel = "Arrastra un archivo aquí",
  showList = true,
  className,
  maxFiles = 1,
  ...props
}: Omit<FileUploadRootProps, "children"> & {
  hint?: React.ReactNode;
  triggerLabel?: string;
  dropLabel?: string;
  showList?: boolean;
}) {
  return (
    <FileUpload
      maxFiles={maxFiles}
      multiple={maxFiles > 1}
      className={cn("w-full", className)}
      {...props}
    >
      <FileUploadDropzone className="gap-1.5 p-5 text-center">
        <span className="flex size-10 items-center justify-center rounded-full bg-ams-soft text-ams-navy">
          <Upload className="size-4" aria-hidden />
        </span>
        <p className="text-sm font-bold text-ams-navy">{dropLabel}</p>
        {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
        <FileUploadTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-1"
            disabled={props.disabled}
          >
            {triggerLabel}
          </Button>
        </FileUploadTrigger>
      </FileUploadDropzone>
      {showList ? (
        <FileUploadList>
          {(props.value ?? []).map((file) => (
            <FileUploadItem
              key={`${file.name}-${file.lastModified}`}
              value={file}
            >
              <FileUploadItemPreview />
              <FileUploadItemMetadata />
              <FileUploadItemProgress className="max-w-24" />
              <FileUploadItemDelete asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Quitar ${file.name}`}
                >
                  <X />
                </Button>
              </FileUploadItemDelete>
            </FileUploadItem>
          ))}
        </FileUploadList>
      ) : null}
    </FileUpload>
  );
}

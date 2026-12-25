"use client";
import { useRef, type ComponentProps } from "react";
import { Button } from "@workspace/ui/components/button";
import { IMAGE_ACCEPT } from "@/lib/use-image-upload";

/** Button that opens the file dialog for a single image. */
export function ImagePickerButton({
  onPick,
  children,
  ...props
}: Omit<ComponentProps<typeof Button>, "onClick" | "type"> & {
  onPick: (file: File) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        accept={IMAGE_ACCEPT}
        hidden
        tabIndex={-1}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) onPick(file);
        }}
      />
      <Button
        type="button"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => input.current?.click()}
        {...props}
      >
        {children}
      </Button>
    </>
  );
}

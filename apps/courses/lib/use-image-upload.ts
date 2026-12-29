"use client";
import { useState } from "react";
import { toast } from "sonner";
import { uploadedImageUrl } from "@/lib/uploaded-image-url";
import { useUploadThing } from "@/lib/uploadthing-client";

export const IMAGE_ACCEPT = "image/jpeg,image/png,image/webp,image/gif";
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

export function useImageUpload() {
  const [uploading, setUploading] = useState(0);
  const { startUpload } = useUploadThing("courseImage");

  async function upload(file: File) {
    if (!IMAGE_ACCEPT.split(",").includes(file.type)) {
      toast.error("Usa una imagen JPG, PNG, WebP o GIF.");
      return null;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      toast.error("La imagen pesa más de 8 MB.");
      return null;
    }
    setUploading((count) => count + 1);
    try {
      const [uploaded] = (await startUpload([file])) ?? [];
      const url = uploadedImageUrl(uploaded);
      if (!url) throw new Error("No se pudo subir la imagen.");
      return url;
    } catch (error) {
      toast.error(
        error instanceof Error && error.message && !(error instanceof TypeError)
          ? error.message
          : "No se pudo subir la imagen.",
      );
      return null;
    } finally {
      setUploading((count) => count - 1);
    }
  }

  return { upload, uploading: uploading > 0 };
}

import { generateReactHelpers } from "@uploadthing/react";
import type { CoursesFileRouter } from "@/lib/uploadthing";

export const { useUploadThing } = generateReactHelpers<CoursesFileRouter>();

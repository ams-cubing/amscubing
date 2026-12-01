import { generateReactHelpers } from "@uploadthing/react";

import type { WebFileRouter } from "@/lib/uploadthing";

export const { useUploadThing, uploadFiles } =
  generateReactHelpers<WebFileRouter>();

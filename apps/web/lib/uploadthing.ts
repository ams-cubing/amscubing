import { createUploadthing, type FileRouter } from "uploadthing/next";
import { UploadThingError } from "uploadthing/server";
import { headers } from "next/headers";

import { consumeRateLimit } from "@workspace/db/rate-limit";
import { recordUpload } from "@workspace/db/uploads";
import { log } from "@workspace/server/log";

import { auth } from "@/lib/auth";
import { requireDelegate } from "@/lib/session";

const f = createUploadthing();

export const webFileRouter = {
  formFile: f({
    pdf: { maxFileSize: "8MB", maxFileCount: 1 },
    image: { maxFileSize: "8MB", maxFileCount: 1 },
  })
    .middleware(async () => {
      const session = await auth.api.getSession({
        headers: await headers(),
      });
      if (!session?.user) throw new UploadThingError("Inicia sesión");
      const { allowed } = await consumeRateLimit({
        key: `web:form-upload:user:${session.user.id}`,
        windowMs: 10 * 60 * 1000,
        max: 20,
      });
      if (!allowed) {
        throw new UploadThingError("Demasiadas cargas. Espera unos minutos.");
      }
      return { userId: session.user.id };
    })
    .onUploadComplete(async ({ metadata, file }) => {
      const url = file.ufsUrl ?? file.url;
      try {
        await recordUpload({
          key: file.key,
          url,
          name: file.name,
          app: "web",
          route: "formFile",
          userId: metadata.userId,
        });
      } catch (error) {
        log.error("upload.record_failed", {
          app: "web",
          key: file.key,
          error,
        });
      }
      return { url, key: file.key, name: file.name };
    }),
  /** Equipment reference PDFs; the admin action attaches the recorded key to a type. */
  equipmentDocument: f({
    pdf: { maxFileSize: "16MB", maxFileCount: 1 },
  })
    .middleware(async () => {
      const result = await requireDelegate();
      if (!result.ok) throw new UploadThingError(result.message);
      const userId = result.session.user.id;
      const { allowed } = await consumeRateLimit({
        key: `web:equipment-document:user:${userId}`,
        windowMs: 10 * 60 * 1000,
        max: 20,
      });
      if (!allowed) {
        throw new UploadThingError("Demasiadas cargas. Espera unos minutos.");
      }
      return { userId };
    })
    .onUploadComplete(async ({ metadata, file }) => {
      const url = file.ufsUrl ?? file.url;
      await recordUpload({
        key: file.key,
        url,
        name: file.name,
        app: "web",
        route: "equipmentDocument",
        userId: metadata.userId,
      });
      return { url, key: file.key, name: file.name };
    }),
} satisfies FileRouter;

export type WebFileRouter = typeof webFileRouter;

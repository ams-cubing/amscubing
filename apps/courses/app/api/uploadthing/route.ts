import { createRouteHandler } from "uploadthing/next";
import { coursesFileRouter } from "@/lib/uploadthing";

export const { GET, POST } = createRouteHandler({
  router: coursesFileRouter,
});

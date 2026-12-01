import { createRouteHandler } from "uploadthing/next";

import { webFileRouter } from "@/lib/uploadthing";

export const { GET, POST } = createRouteHandler({
  router: webFileRouter,
});

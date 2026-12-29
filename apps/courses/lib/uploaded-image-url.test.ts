import { expect, it } from "vitest";
import { uploadedImageUrl } from "./uploaded-image-url";

it("usa la URL del callback cuando existe", () => {
  expect(
    uploadedImageUrl({
      serverData: { url: "https://cdn.example/callback.png" },
      ufsUrl: "https://cdn.example/ufs.png",
      url: "https://cdn.example/legacy.png",
    }),
  ).toBe("https://cdn.example/callback.png");
});

it("cae a ufsUrl si serverData no llega", () => {
  expect(
    uploadedImageUrl({
      ufsUrl: "https://cdn.example/ufs.png",
      url: "https://cdn.example/legacy.png",
    }),
  ).toBe("https://cdn.example/ufs.png");
});

it("no truena si serverData es undefined", () => {
  expect(uploadedImageUrl({ serverData: undefined })).toBeNull();
  expect(uploadedImageUrl(undefined)).toBeNull();
});

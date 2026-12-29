/** UploadThing may omit `serverData` when the callback payload is missing. */
export function uploadedImageUrl(
  uploaded:
    | {
        serverData?: { url?: string | null } | null;
        ufsUrl?: string | null;
        url?: string | null;
      }
    | undefined,
) {
  return uploaded?.serverData?.url || uploaded?.ufsUrl || uploaded?.url || null;
}

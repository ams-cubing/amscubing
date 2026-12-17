"use client";

import * as React from "react";
import { Copy, Download } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@workspace/ui/components/button";

function loadImageFromUrl(url: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("svg image load failed"));
    img.src = url;
  });
}

/**
 * Rasterize an inline-styled HTML node (email table) to a PNG blob.
 *
 * Uses SVG foreignObject. Must be a data: URL (not blob:) so the canvas is
 * not tainted — blob + foreignObject still taints on WebKit and used to on
 * Chromium, which makes canvas.toBlob return null.
 */
async function elementToPngBlob(element: HTMLElement): Promise<Blob> {
  const width = Math.max(1, Math.ceil(element.scrollWidth));
  const height = Math.max(1, Math.ceil(element.scrollHeight));
  const scale = Math.min(2, Math.max(1, window.devicePixelRatio || 1));

  // Build a standalone XHTML document so foreignObject gets well-formed XML
  // (self-closing tags, xmlns). Required for SVG → canvas rasterization.
  const doc = document.implementation.createHTMLDocument("");
  const clone = element.cloneNode(true) as HTMLElement;
  clone.style.margin = "0";
  clone.style.background = "#ffffff";
  clone.style.width = `${width}px`;
  clone.style.overflow = "visible";
  doc.body.style.margin = "0";
  doc.body.style.background = "#ffffff";
  doc.body.appendChild(doc.importNode(clone, true));
  doc.documentElement.setAttribute("xmlns", "http://www.w3.org/1999/xhtml");
  const xhtml = new XMLSerializer().serializeToString(doc.documentElement);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><foreignObject x="0" y="0" width="${width}" height="${height}">${xhtml}</foreignObject></svg>`;
  // data: URI keeps the canvas origin-clean with foreignObject (blob: taints
  // on WebKit and historically on Chromium, so toBlob returns null).
  const svgUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

  const img = await loadImageFromUrl(svgUrl);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  ctx.scale(scale, scale);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png"),
  );
  if (!blob) throw new Error("toBlob");
  return blob;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  // Defer revoke so the download can start.
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

async function copyPngToClipboard(blob: Blob) {
  if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") {
    throw new Error("clipboard");
  }
  // Some browsers only accept a Blob; others accept Promise<Blob>.
  await navigator.clipboard.write([
    new ClipboardItem({ "image/png": blob }),
  ]);
}

export function BudgetSummaryExport({
  html,
  filenameBase,
}: {
  html: string;
  filenameBase: string;
}) {
  const captureRef = React.useRef<HTMLDivElement>(null);
  const [busy, setBusy] = React.useState<"copy" | "download" | null>(null);

  const capture = React.useCallback(async () => {
    const node = captureRef.current;
    if (!node) throw new Error("missing node");
    return elementToPngBlob(node);
  }, []);

  const onCopy = () => {
    setBusy("copy");
    void (async () => {
      try {
        const blob = await capture();
        await copyPngToClipboard(blob);
        toast.success("Tabla copiada como imagen");
      } catch {
        toast.error(
          "No se pudo copiar la imagen. Prueba Descargar o usa otro navegador.",
        );
      } finally {
        setBusy(null);
      }
    })();
  };

  const onDownload = () => {
    setBusy("download");
    void (async () => {
      try {
        const blob = await capture();
        const safe =
          filenameBase
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "")
            .slice(0, 60) || "resumen-gastos";
        downloadBlob(blob, `${safe}.png`);
        toast.success("Imagen descargada");
      } catch {
        toast.error("No se pudo generar la imagen");
      } finally {
        setBusy(null);
      }
    })();
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={busy != null}
          onClick={onCopy}
        >
          <Copy className="size-4" />
          {busy === "copy" ? "Copiando…" : "Copiar imagen"}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={busy != null}
          onClick={onDownload}
        >
          <Download className="size-4" />
          {busy === "download" ? "Descargando…" : "Descargar PNG"}
        </Button>
      </div>
      <div
        ref={captureRef}
        className="overflow-x-auto rounded-md border bg-white p-2"
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </div>
  );
}

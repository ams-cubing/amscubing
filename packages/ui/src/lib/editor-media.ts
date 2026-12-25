import { type Editor, Extension, mergeAttributes, Node } from "@tiptap/core";
import { Image } from "@tiptap/extension-image";
import { TableKit } from "@tiptap/extension-table";
import { Plugin } from "@tiptap/pm/state";

const Iframe = Node.create({
  name: "iframe",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      src: { default: null },
      title: { default: null },
      allowfullscreen: {
        default: true,
        parseHTML: (element) => element.hasAttribute("allowfullscreen"),
        renderHTML: (attributes) =>
          attributes.allowfullscreen ? { allowfullscreen: "" } : {},
      },
    };
  },
  parseHTML() {
    return [{ tag: "iframe[src]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["iframe", mergeAttributes(HTMLAttributes)];
  },
});

const Video = Node.create({
  name: "video",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      src: {
        default: null,
        parseHTML: (element) =>
          element.getAttribute("src") ??
          element.querySelector("source")?.getAttribute("src") ??
          null,
      },
      poster: { default: null },
      controls: {
        default: true,
        parseHTML: () => true,
        renderHTML: () => ({ controls: "" }),
      },
    };
  },
  parseHTML() {
    return [{ tag: "video" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["video", mergeAttributes(HTMLAttributes)];
  },
});

/**
 * Nodes that imported WordPress HTML uses beyond StarterKit. Without them
 * Tiptap silently drops images, embeds and tables when the content loads.
 */
export const editorMediaExtensions = [
  Image.configure({ inline: true }),
  Iframe,
  Video,
  TableKit.configure({ table: { resizable: false } }),
];

/** Images in a clipboard or drag payload. Safari exposes copied images only through `items`. */
function imageFiles(data: DataTransfer | null) {
  const files = [...(data?.files ?? [])];
  if (!files.length)
    for (const item of [...(data?.items ?? [])])
      if (item.kind === "file") {
        const file = item.getAsFile();
        if (file) files.push(file);
      }
  return files.filter((file) => file.type.startsWith("image/"));
}

/**
 * Hands pasted or dropped image files to `onFiles` instead of letting the
 * browser embed them as base64. `pos` is the drop point, or null for pastes.
 * Pastes that also carry text (e.g. from Word) are left to the editor.
 */
export function imageFileHandler(
  onFiles: (editor: Editor, files: File[], pos: number | null) => void,
) {
  return Extension.create({
    name: "imageFileHandler",
    addProseMirrorPlugins() {
      const { editor } = this;
      return [
        new Plugin({
          props: {
            handlePaste: (view, event) => {
              const files = imageFiles(event.clipboardData);
              if (
                !view.editable ||
                !files.length ||
                event.clipboardData?.getData("text/plain").trim()
              )
                return false;
              onFiles(editor, files, null);
              return true;
            },
            handleDrop: (view, event) => {
              const files = imageFiles(event.dataTransfer);
              if (!view.editable || !files.length) return false;
              event.preventDefault();
              const pos =
                view.posAtCoords({ left: event.clientX, top: event.clientY })
                  ?.pos ?? null;
              onFiles(editor, files, pos);
              return true;
            },
          },
        }),
      ];
    },
  });
}

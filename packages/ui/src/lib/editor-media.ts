import { mergeAttributes, Node } from "@tiptap/core";
import { Image } from "@tiptap/extension-image";
import { TableKit } from "@tiptap/extension-table";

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

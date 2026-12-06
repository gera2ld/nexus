// What kind of view a file gets, shared by the Files page and the share
// viewer.

export type PreviewKind = "markdown" | "html";
export type Kind = "image" | "video" | "audio" | "pdf" | PreviewKind | "text" | "unknown";

/** Files over this open read-only (docs/WEB.md). */
export const EDIT_LIMIT = 5 << 20;
/** Files over this aren't loaded into the page at all; they'd stall the tab. */
export const OPEN_LIMIT = 50 << 20;
/** How much of an unknown file is read to tell text from binary. */
export const SNIFF_BYTES = 8192;

/** What a file is from its type and name; "unknown" files are sniffed for text. */
export function kindOf(type: string, name: string): Kind {
  const t = type.split(";")[0].trim().toLowerCase();
  if (t.startsWith("image/")) return "image";
  if (t.startsWith("video/")) return "video";
  if (t.startsWith("audio/")) return "audio";
  if (t === "application/pdf") return "pdf";
  if (t === "text/markdown" || /\.(md|markdown)$/i.test(name)) return "markdown";
  if (t === "text/html" || /\.html?$/i.test(name)) return "html";
  if (t.startsWith("text/") || /[/+](json|xml|yaml|toml|javascript|ecmascript|x-sh|x-shellscript|sql|graphql|x-ndjson)$/.test(t))
    return "text";
  return "unknown";
}

/** Whether bytes look binary (a NUL in the first SNIFF_BYTES). */
export const looksBinary = (bytes: Uint8Array) => bytes.subarray(0, SNIFF_BYTES).includes(0);

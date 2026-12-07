// The rendered view of a markdown or HTML file, in its own bundle. Nothing
// is sanitized: the document goes to public/preview.html, which runs it
// with an opaque origin, so its scripts can't read the app's storage and
// the app's cookies aren't sent with its requests. Relative files that need
// a sign-in don't load (docs/WEB.md). A srcdoc frame wouldn't do: it
// inherits the app's CSP, which blocks inline scripts.
import { marked } from "marked";
import { useEffect, useRef, useState } from "react";
import { viewerText } from "@/i18n/viewer";
import { tableViewer, type PreviewKind } from "./kinds";

const MARKDOWN_STYLE = `
:root { color-scheme: light dark; }
body { margin: 0 auto; max-width: 52rem; padding: 1.5rem 2rem; font: 15px/1.6 system-ui, sans-serif; overflow-wrap: break-word; }
img, video { max-width: 100%; }
pre, code { font: 13px/1.5 ui-monospace, monospace; }
pre { padding: .75rem 1rem; overflow: auto; border-radius: 6px; background: color-mix(in srgb, currentColor 7%, transparent); }
:not(pre) > code { padding: .1em .3em; border-radius: 4px; background: color-mix(in srgb, currentColor 9%, transparent); }
table { border-collapse: collapse; }
th, td { border: 1px solid color-mix(in srgb, currentColor 25%, transparent); padding: .3rem .6rem; }
blockquote { margin-left: 0; padding-left: 1rem; border-left: 3px solid color-mix(in srgb, currentColor 25%, transparent); opacity: .85; }
hr { border: 0; border-top: 1px solid color-mix(in srgb, currentColor 20%, transparent); }
`;

/** The frame's document: the file, with relative links resolved against the raw folder. */
function documentFor(kind: "markdown" | "html", text: string, base: string) {
  const head = `<base href="${base.replace(/"/g, "&quot;")}" target="_blank">`;
  if (kind === "markdown") {
    const body = marked.parse(text, { async: false, gfm: true });
    return `<!doctype html><html><head><meta charset="utf-8">${head}<style>${MARKDOWN_STYLE}</style></head><body>${body}</body></html>`;
  }
  // HTML: the base must come before any link, but after a doctype, or the
  // page drops into quirks mode.
  const doctype = /^\s*<!doctype[^>]*>/i.exec(text)?.[0] ?? "";
  return doctype + head + text.slice(doctype.length);
}

export default function Preview({ kind, text, base, title }: { kind: PreviewKind; text: string; base: string; title: string }) {
  if (kind === "table") return <TableView data={text} name={title} />;
  const doc = documentFor(kind, text, base);
  // A new frame for each document: the frame writes only the first it gets.
  return <Frame key={doc} doc={doc} kind={kind} title={title} />;
}

function Frame({ doc, kind, title }: { doc: string; kind: "markdown" | "html"; title: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      const w = frame.current?.contentWindow;
      // The frame's origin is opaque, so "*" is the only target that reaches it.
      if (w && e.source === w && e.data === "nexus-preview-ready") w.postMessage(doc, "*");
    };
    addEventListener("message", onMessage);
    return () => removeEventListener("message", onMessage);
  }, [doc]);
  return (
    <iframe
      ref={frame}
      sandbox="allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads"
      src={`${import.meta.env.BASE_URL}preview.html`}
      title={title}
      className={kind === "html" ? "size-full bg-white" : "size-full"}
    />
  );
}

/**
 * The viewer's address with its search bar (filters), sorting by header and
 * column numbers (for #n:keyword filters) turned on; flags already in the
 * configured address are kept.
 */
function withSearch(addr: string) {
  const u = new URL(addr);
  for (const flag of ["search", "sorting", "colnum"]) if (!u.searchParams.has(flag)) u.searchParams.set(flag, "1");
  return u.href;
}

/**
 * A CSV or TSV file in the table viewer, another site's page (docs/WEB.md).
 * Nexus reads the file and posts it to the frame, so the viewer never needs
 * access to Nexus; the name tells it the format. It keeps its own origin,
 * which its messages need, and gets nothing of Nexus's.
 */
export function TableView({ data, name }: { data: Blob | string; name: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const ready = useRef(false);
  const [error, setError] = useState("");
  const origin = new URL(tableViewer).origin;
  const src = withSearch(tableViewer);

  useEffect(() => {
    const send = () => {
      const blob = typeof data === "string" ? new Blob([data], { type: "text/plain" }) : data;
      frame.current?.contentWindow?.postMessage({ type: "hypertable:load", data: blob, name }, origin);
    };
    // New data for a viewer that's already listening (unsaved edits).
    if (ready.current) send();
    const onMessage = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow || e.origin !== origin) return;
      if (e.data?.type === "hypertable:ready") {
        ready.current = true;
        send();
      } else if (e.data?.type === "hypertable:loaded") {
        setError(e.data.ok ? "" : String(e.data.error ?? viewerText.tableFailed));
      }
    };
    addEventListener("message", onMessage);
    return () => removeEventListener("message", onMessage);
  }, [data, name, origin]);

  return (
    <div className="flex size-full flex-col">
      {error && (
        <p role="alert" className="p-3 text-sm text-destructive">
          {error}
        </p>
      )}
      {/* The viewer is another origin, so allow-same-origin keeps it on its own origin, never Nexus's;
          allow-forms lets its search box submit. The sandbox still stops it navigating the app or opening popups. */}
      {/* oxlint-disable-next-line react/iframe-missing-sandbox */}
      <iframe ref={frame} src={src} sandbox="allow-scripts allow-same-origin allow-forms" title={name} className="min-h-0 w-full flex-1" />
    </div>
  );
}

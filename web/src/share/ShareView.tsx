import { Code, Download, ExternalLink, Eye, File } from "lucide-react";
import { lazy, Suspense, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { formatSize, formatTime } from "@/lib/format";
import { kindOf, looksBinary, OPEN_LIMIT, SNIFF_BYTES, type Kind } from "@/pages/files/kinds";

const Editor = lazy(() => import("@/pages/files/Editor"));
const Preview = lazy(() => import("@/pages/files/Preview"));
const TableView = lazy(() => import("@/pages/files/Preview").then((m) => ({ default: m.TableView })));

// Not the app's Loading: that module pulls in the dashboard's sign-in.
const Loading = () => <p className="text-sm text-muted-foreground">Loading…</p>;

type Info = { name: string; type: string; size?: number; modified?: Date; kind: Kind };
type Text = { ok: true; text: string } | { ok: false; why: string };

/** The shared file: the page's own address, without ?view. */
const raw = location.pathname;
const name = decodeURIComponent(raw.slice(raw.lastIndexOf("/") + 1));

/** What the share put in the page about its file, if it did. */
function embedded(): Info | null {
  const el = document.getElementById("nexus-file");
  if (!el?.textContent) return null;
  try {
    const f = JSON.parse(el.textContent) as { type: string; size: number; modified: string };
    return { name, type: f.type, size: f.size, modified: new Date(f.modified), kind: kindOf(f.type, name) };
  } catch {
    return null;
  }
}

async function head(): Promise<Info> {
  const known = embedded();
  if (known) return known;
  const r = await fetch(raw, { method: "HEAD" });
  if (!r.ok) throw new Error(r.status === 404 ? "This link doesn't work anymore." : `The file can't be opened (${r.status}).`);
  const type = r.headers.get("Content-Type") ?? "";
  const lm = r.headers.get("Last-Modified");
  const len = r.headers.get("Content-Length");
  return {
    name,
    type,
    // A proxy that compresses may drop Content-Length: the size is then unknown, not 0.
    size: len === null ? undefined : Number(len),
    modified: lm ? new Date(lm) : undefined,
    kind: kindOf(type, name),
  };
}

async function loadText(info: Info): Promise<Text> {
  if (info.kind === "unknown" && info.size !== 0) {
    const r = await fetch(raw, { headers: { Range: `bytes=0-${SNIFF_BYTES - 1}` } });
    if (looksBinary(new Uint8Array(await r.arrayBuffer()))) return { ok: false, why: "There's no preview for this kind of file." };
  }
  if ((info.size ?? 0) > OPEN_LIMIT) return { ok: false, why: "This file is too large to show here." };
  const r = await fetch(raw);
  if (!r.ok) return { ok: false, why: `The file can't be opened (${r.status}).` };
  try {
    return { ok: true, text: new TextDecoder("utf-8", { fatal: true }).decode(await r.arrayBuffer()) };
  } catch {
    return { ok: false, why: "This file isn't UTF-8 text, so it can't be shown here." };
  }
}

export function ShareView() {
  const [info, setInfo] = useState<Info | null>(null);
  const [error, setError] = useState("");
  // Whether the text is shown as source; null when there's no preview to swap with.
  const [source, setSource] = useState<boolean | null>(null);
  useEffect(() => {
    head().then(setInfo, (e: Error) => setError(e.message));
  }, []);
  useEffect(() => {
    document.title = name;
  }, []);

  return (
    <div className="flex h-svh flex-col">
      <header className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b px-4 py-3">
        <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="size-6" />
        <div className="mr-auto min-w-0">
          <h1 className="truncate font-semibold">{name}</h1>
          {info && (
            <p className="text-sm text-muted-foreground">
              {[info.size === undefined ? "" : formatSize(info.size), info.modified ? formatTime(info.modified) : ""]
                .filter(Boolean)
                .join(" · ")}
            </p>
          )}
        </div>
        {source !== null && (
          <Button variant="outline" size="sm" onClick={() => setSource(!source)}>
            {source ? (
              <>
                <Eye /> Preview
              </>
            ) : (
              <>
                <Code /> Source
              </>
            )}
          </Button>
        )}
        <Button variant="outline" size="sm" asChild>
          <a href={raw} target="_blank" rel="noreferrer">
            <ExternalLink /> Raw
          </a>
        </Button>
        <Button size="sm" asChild>
          <a href={raw} download={name}>
            <Download /> Download
          </a>
        </Button>
      </header>
      <main className="flex min-h-0 flex-1 flex-col">
        {error ? (
          <p role="alert" className="p-4 text-sm text-destructive">
            {error}
          </p>
        ) : !info ? (
          <Loading />
        ) : (
          <Body info={info} source={!!source} onSource={setSource} />
        )}
      </main>
    </div>
  );
}

type Swap = { source: boolean; onSource: (s: boolean) => void };

function Body({ info, ...swap }: { info: Info } & Swap) {
  // Viewers fill the page below the header, edge to edge.
  const box = "relative grid min-h-80 flex-1 place-items-center bg-muted/30";
  const fit = "absolute inset-0 m-auto max-h-full max-w-full";
  switch (info.kind) {
    case "image":
      return (
        <div className={box}>
          <img src={raw} alt={name} className={fit} />
        </div>
      );
    case "video":
      return (
        <div className={box}>
          <video src={raw} controls className={fit} />
        </div>
      );
    case "audio":
      return (
        <div className={box}>
          <audio src={raw} controls className="w-full max-w-xl px-4" />
        </div>
      );
    case "pdf":
      return (
        <div className={box}>
          {/* Not sandboxed: Chrome's PDF viewer won't run in a sandbox (docs/ARCHITECTURE.md). */}
          {/* oxlint-disable-next-line react/iframe-missing-sandbox */}
          <iframe src={raw} title={name} className="absolute inset-0 size-full bg-white" />
        </div>
      );
    case "table":
      // The table viewer takes files of any size; ones too large to show as text skip the source view.
      if ((info.size ?? 0) > OPEN_LIMIT) return <LargeTable />;
      return <TextBody info={info} {...swap} />;
    default:
      return <TextBody info={info} {...swap} />;
  }
}

function LargeTable() {
  const [data, setData] = useState<Blob | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    fetch(raw).then(
      (r) => (r.ok ? r.blob().then(setData) : setError(`The file can't be opened (${r.status}).`)),
      (e: Error) => setError(e.message),
    );
  }, []);
  if (error)
    return (
      <p role="alert" className="p-4 text-sm text-destructive">
        {error}
      </p>
    );
  if (!data) return <Loading />;
  return (
    <div className="min-h-80 flex-1 overflow-hidden">
      <Suspense fallback={<Loading />}>
        <TableView data={data} name={name} />
      </Suspense>
    </div>
  );
}

function TextBody({ info, source, onSource }: { info: Info } & Swap) {
  const [text, setText] = useState<Text | null>(null);
  const preview = info.kind === "markdown" || info.kind === "html" || info.kind === "table" ? info.kind : undefined;
  useEffect(() => {
    loadText(info).then(setText, (e: Error) => setText({ ok: false, why: e.message }));
  }, [info]);
  // The header's Source button appears once there's text to show both ways.
  useEffect(() => {
    if (preview && text?.ok) onSource(false);
  }, [preview, text, onSource]);

  if (!text) return <Loading />;
  if (!text.ok)
    return (
      <div className="m-4 grid place-items-center gap-2 rounded-lg border border-dashed p-12 text-center text-sm text-muted-foreground">
        <File className="size-8" />
        <p>{text.why}</p>
        <p>Download it to open it.</p>
      </div>
    );
  return (
    <div className="min-h-80 flex-1 overflow-hidden">
      <Suspense fallback={<Loading />}>
        {preview && !source ? (
          <Preview kind={preview} text={text.text} base={new URL(raw, location.href).href} title={name} />
        ) : (
          <Editor name={name} value={text.text} readOnly onChange={() => {}} onSave={() => {}} />
        )}
      </Suspense>
    </div>
  );
}

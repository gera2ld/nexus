import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Code, Eye, ExternalLink, File, Link2, Save } from "lucide-react";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useBlocker, useSearchParams } from "react-router";
import { toast } from "sonner";
import { DavError, parentOf, rawPath, rawURL, readBlob, readText, stat, writeText, type Entry } from "@/api/dav";
import { Confirm } from "@/components/Confirm";
import { HeaderCrumbs } from "@/components/Layout";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { ViewerLoading } from "@/components/ViewerLoading";
import { t } from "@/i18n";
import { formatSize, formatTime } from "@/lib/format";
import { EntryMenu } from "./actions";
import { FolderView } from "./Files";
import { Crumbs, useReadOnly } from "./common";
import { ShareDialog } from "./ShareDialog";
import { EDIT_LIMIT, kindOf, looksBinary, OPEN_LIMIT, SNIFF_BYTES, type PreviewKind } from "./kinds";

const Editor = lazy(() => import("./Editor"));
const Preview = lazy(() => import("./Preview"));
const TableView = lazy(() => import("./Preview").then((m) => ({ default: m.TableView })));

/** The box a file opens in, before it does: every stage of loading looks the same. */
const LoadingBox = () => (
  <div className="min-h-80 flex-1 overflow-hidden rounded-lg border">
    <ViewerLoading />
  </div>
);

/** A file on the Files page: a preview, the editor for text, or a download. */
export function FileView({ path }: { path: string }) {
  const st = useQuery({ queryKey: ["dav-stat", path], queryFn: () => stat(path), retry: false, gcTime: 0 });
  if (st.data?.dir) return <FolderView path={path + "/"} />;
  if (!st.data) {
    return (
      <>
        <HeaderCrumbs>
          <Crumbs path={path} />
        </HeaderCrumbs>
        {st.error ? (
          <p role="alert" className="text-sm text-destructive">
            {st.error.message}
          </p>
        ) : (
          <>
            {/* As tall as FileHeader's line of buttons, so the box is already in place. */}
            <div className="mb-4 h-8 shrink-0" />
            <LoadingBox />
          </>
        )}
      </>
    );
  }
  const e = st.data;
  const kind = kindOf(e.type, e.name);
  // The raw file is read with the session cookie; the ETag in the address
  // makes the browser fetch it again after a change.
  const src = `${rawPath(path)}?v=${encodeURIComponent(e.etag)}`;
  // The table viewer takes files of any size; ones too large for the editor skip it.
  if (kind === "table" && e.size > OPEN_LIMIT) return <LargeTable entry={e} />;
  if (kind === "markdown" || kind === "html" || kind === "table") return <TextFile entry={e} sniff={false} preview={kind} />;
  if (kind === "text" || kind === "unknown") return <TextFile entry={e} sniff={kind === "unknown"} />;
  return (
    <>
      <FileHeader entry={e} />
      {/* Absolute children take the box's size: shrunk to fit, never enlarged. */}
      <div className="relative grid min-h-80 flex-1 place-items-center rounded-lg border bg-muted/30 p-4">
        {kind === "image" && (
          <img src={src} alt={e.name} className="absolute inset-4 m-auto max-h-[calc(100%-2rem)] max-w-[calc(100%-2rem)]" />
        )}
        {kind === "video" && (
          <video src={src} controls className="absolute inset-4 m-auto max-h-[calc(100%-2rem)] max-w-[calc(100%-2rem)]" />
        )}
        {kind === "audio" && <audio src={src} controls className="w-full max-w-xl" />}
        {/* Not sandboxed: Chrome's PDF viewer won't run in a sandbox (docs/ARCHITECTURE.md). */}
        {/* oxlint-disable-next-line react/iframe-missing-sandbox */}
        {kind === "pdf" && <iframe src={src} title={e.name} className="absolute inset-0 size-full rounded-lg bg-white" />}
      </div>
    </>
  );
}

function FileHeader({ entry: e, children }: { entry: Entry; children?: React.ReactNode }) {
  const [sharing, setSharing] = useState(false);
  return (
    <div className="mb-4 grid shrink-0 gap-3">
      <HeaderCrumbs>
        <Crumbs path={e.path} />
      </HeaderCrumbs>
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-auto text-sm text-muted-foreground">
          {formatSize(e.size)} · {formatTime(e.modified)}
        </span>
        {children}
        <Button variant="outline" size="sm" onClick={() => setSharing(true)}>
          <Link2 /> {t.share}
        </Button>
        {sharing && <ShareDialog entry={e} onClose={() => setSharing(false)} />}
        <Button variant="outline" size="sm" asChild>
          <a href={rawPath(e.path)} target="_blank" rel="noreferrer">
            <ExternalLink /> {t.raw}
          </a>
        </Button>
        <EntryMenu entry={e} onPage />
      </div>
    </div>
  );
}

/** A CSV or TSV file too large to open as text: the table only, read as a Blob. */
function LargeTable({ entry: e }: { entry: Entry }) {
  const q = useQuery({
    queryKey: ["dav-blob", e.path, e.etag],
    queryFn: () => readBlob(e.path),
    retry: false,
    gcTime: 0,
    staleTime: Infinity,
  });
  return (
    <>
      <FileHeader entry={e} />
      <p className="mb-3 text-sm text-muted-foreground">{t.file.tableOnly}</p>
      <div className="min-h-80 flex-1 overflow-hidden rounded-lg border">
        {q.data ? (
          <Suspense fallback={<ViewerLoading />}>
            <TableView data={q.data} name={e.name} />
          </Suspense>
        ) : q.error ? (
          <p role="alert" className="p-4 text-sm text-destructive">
            {q.error.message}
          </p>
        ) : (
          <ViewerLoading />
        )}
      </div>
    </>
  );
}

function NoPreview({ entry, why }: { entry: Entry; why: string }) {
  return (
    <>
      <FileHeader entry={entry} />
      <div className="grid place-items-center gap-2 rounded-lg border border-dashed p-12 text-center text-sm text-muted-foreground">
        <File className="size-8" />
        <p>{why}</p>
      </div>
    </>
  );
}

type Loaded = { ok: true; text: string; etag: string } | { ok: false; why: string; text?: undefined; etag?: undefined };

async function load(e: Entry, sniff: boolean): Promise<Loaded> {
  if (sniff && e.size > 0) {
    const head = await readText(e.path, SNIFF_BYTES);
    if (looksBinary(head.bytes)) return { ok: false, why: t.noPreview };
  }
  if (e.size > OPEN_LIMIT) return { ok: false, why: t.file.tooLarge(formatSize(e.size)) };
  const { bytes, etag } = await readText(e.path);
  try {
    return { ok: true, text: new TextDecoder("utf-8", { fatal: true }).decode(bytes), etag };
  } catch {
    return { ok: false, why: t.file.notText };
  }
}

function TextFile({ entry: e, sniff, preview }: { entry: Entry; sniff: boolean; preview?: PreviewKind }) {
  const mountReadOnly = useReadOnly(e.path);
  const tooBig = e.size > EDIT_LIMIT;
  const readOnly = mountReadOnly || tooBig;
  const qc = useQueryClient();
  // The header's size and time, and the folder's listing, after a change.
  const refreshInfo = () => {
    void qc.invalidateQueries({ queryKey: ["dav-stat", e.path] });
    void qc.invalidateQueries({ queryKey: ["dav", parentOf(e.path)] });
  };
  const q = useQuery({
    queryKey: ["dav-text", e.path],
    queryFn: () => load(e, sniff),
    retry: false,
    gcTime: 0,
    staleTime: Infinity,
    structuralSharing: false,
  });

  if (!q.data) {
    return (
      <>
        <FileHeader entry={e} />
        {q.error ? (
          <p role="alert" className="text-sm text-destructive">
            {q.error.message}
          </p>
        ) : (
          <LoadingBox />
        )}
      </>
    );
  }
  if (!q.data.ok) return <NoPreview entry={e} why={q.data.why} />;
  // Each load starts a fresh editor with that load's text and ETag.
  return (
    <TextEditor
      key={q.dataUpdatedAt}
      entry={e}
      preview={preview}
      loaded={q.data}
      readOnly={readOnly}
      tooBig={tooBig && !mountReadOnly}
      refreshInfo={refreshInfo}
      reload={() => {
        void q.refetch();
        refreshInfo();
      }}
    />
  );
}

function TextEditor(props: {
  entry: Entry;
  preview?: PreviewKind;
  loaded: { text: string; etag: string };
  readOnly: boolean;
  tooBig: boolean;
  refreshInfo: () => void;
  reload: () => void;
}) {
  const { entry: e, readOnly, refreshInfo } = props;
  const [etag, setEtag] = useState(props.loaded.etag);
  const [saved, setSaved] = useState(props.loaded.text);
  const draft = useRef(props.loaded.text);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [conflict, setConflict] = useState(false);
  // Markdown and HTML open rendered; ?source opens the editor. The preview
  // shows the text as it was when it was switched to, saved or not.
  const [params, setParams] = useSearchParams();
  const previewing = !!props.preview && !params.has("source");
  const [shown, setShown] = useState(props.loaded.text);
  // Once opened, the editor stays mounted (hidden) to keep its undo history.
  const [editorOpened, setEditorOpened] = useState(!previewing);
  const toggle = () => {
    if (previewing) setEditorOpened(true);
    else setShown(draft.current);
    setParams(
      (p) => {
        if (previewing) p.set("source", "");
        else p.delete("source");
        return p;
      },
      { replace: true },
    );
  };

  // Unsaved changes: ask before leaving the page or the app's route.
  useEffect(() => {
    if (!dirty) return;
    const warn = (ev: BeforeUnloadEvent) => ev.preventDefault();
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [dirty]);
  const blocker = useBlocker(dirty);

  const save = async (overwrite = false) => {
    if (readOnly || saving) return;
    const text = draft.current;
    setSaving(true);
    try {
      setEtag(await writeText(e.path, text, overwrite ? undefined : etag));
      setSaved(text);
      setDirty(draft.current !== text);
      refreshInfo();
      toast.success(t.saved);
    } catch (err) {
      if (err instanceof DavError && err.status === 412) setConflict(true);
      else toast.error((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <FileHeader entry={e}>
        {props.preview && (
          <Button variant="outline" size="sm" onClick={toggle}>
            {previewing ? (
              <>
                <Code /> {t.source}
              </>
            ) : (
              <>
                <Eye /> {t.preview}
              </>
            )}
          </Button>
        )}
        {!readOnly && (
          <Button size="sm" disabled={!dirty || saving} onClick={() => void save()}>
            <Save /> {saving ? t.saving : dirty ? t.save : t.saved}
          </Button>
        )}
      </FileHeader>
      {props.tooBig && <p className="mb-3 text-sm text-muted-foreground">{t.file.overLimit(formatSize(EDIT_LIMIT))}</p>}
      <div className="min-h-80 flex-1 overflow-hidden rounded-lg border">
        {previewing && (
          <Suspense fallback={<ViewerLoading />}>
            <Preview kind={props.preview!} text={shown} base={rawURL(e.path)} title={e.name} />
          </Suspense>
        )}
        {editorOpened && (
          <div className={previewing ? "hidden" : "h-full"}>
            <Suspense fallback={<ViewerLoading />}>
              <Editor
                name={e.name}
                value={saved}
                readOnly={readOnly}
                onChange={(v) => {
                  draft.current = v;
                  setDirty(v !== saved);
                }}
                onSave={() => void save()}
              />
            </Suspense>
          </div>
        )}
      </div>

      <AlertDialog open={conflict} onOpenChange={setConflict}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t.file.conflictTitle}</AlertDialogTitle>
            <AlertDialogDescription>{t.file.conflictText(e.name)}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t.cancel}</AlertDialogCancel>
            <Button
              variant="outline"
              onClick={() => {
                setConflict(false);
                props.reload();
              }}
            >
              {t.file.reload}
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                setConflict(false);
                void save(true);
              }}
            >
              {t.file.overwrite}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <Confirm
        open={blocker.state === "blocked"}
        onOpenChange={(o) => !o && blocker.reset?.()}
        title={t.file.discardTitle}
        description={t.file.discardText(e.name)}
        action={t.file.discard}
        onConfirm={() => blocker.proceed?.()}
      />
    </>
  );
}

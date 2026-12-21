import { useQueryClient } from "@tanstack/react-query";
import { ChevronRight, CornerLeftUp, FolderInput, FolderPlus, Link2, Search, Trash2, Upload, X } from "lucide-react";
import { useEffect, useRef, useState, type DragEvent } from "react";
import { Link, useParams } from "react-router";
import { toast } from "sonner";
import { mkcol, parentOf, remove, setUser, transfer, upload, type Entry } from "@/api/dav";
import { Confirm } from "@/components/Confirm";
import { HeaderCrumbs, Loading, NotFound } from "@/components/Layout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useMe } from "@/hooks/queries";
import { t } from "@/i18n";
import { useAuth } from "@/lib/auth";
import { formatSize, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { DestinationDialog, EntryMenu, NameDialog } from "./actions";
import { Crumbs, EntryIcon, useFilesLink, useListing, useReadOnly } from "./common";
import { FileView } from "./FileView";
import { ShareDialog, useSharedPaths, type Shareable } from "./ShareDialog";

/**
 * /files and /files/{uid}/…: the signed-in user's files. Both /files and
 * /files/{uid}/ show the mounts; a path ending in / is a folder,
 * anything else a file.
 */
export function Files() {
  const { account } = useAuth();
  const params = useParams();
  const [treeWidth, setTreeWidth] = useTreeWidth();
  if (params.uid && params.uid !== account?.id) return <NotFound home="/" />;
  setUser(account!.id);
  const p = "/" + (params["*"] ?? "");
  const folder = p.endsWith("/");
  return (
    <div
      className="grid min-h-0 flex-1 gap-6 md:grid-cols-[var(--tree-w)_minmax(0,1fr)]"
      style={{ "--tree-w": `${treeWidth}px` } as React.CSSProperties}
    >
      <aside className="relative hidden min-h-0 md:flex md:flex-col">
        <Tree current={p} />
        <ResizeHandle width={treeWidth} onChange={setTreeWidth} />
      </aside>
      {/* Each view fills the height and scrolls its own content; the section scrolls only when the window is too short for that. */}
      <section className="relative flex min-h-0 min-w-0 flex-col overflow-y-auto">
        {folder ? <FolderView key={p} path={p} /> : <FileView key={p} path={p} />}
      </section>
    </div>
  );
}

// ---- the tree ----

const treeWidthKey = "nexus.treeWidth";
const defaultTreeWidth = 224;
const clampTreeWidth = (w: number) => Math.round(Math.min(Math.max(w, 160), Math.max(240, window.innerWidth * 0.6)));

/** The tree's width, remembered in this browser. */
function useTreeWidth() {
  const [width, setWidth] = useState(() => {
    const saved = Number(localStorage.getItem(treeWidthKey));
    return saved ? clampTreeWidth(saved) : defaultTreeWidth;
  });
  const set = (w: number) => {
    const c = clampTreeWidth(w);
    setWidth(c);
    localStorage.setItem(treeWidthKey, String(c));
  };
  return [width, set] as const;
}

/** The divider in the gap right of the tree: drag it, or focus it and use the arrow keys; double-click resets it. */
function ResizeHandle({ width, onChange }: { width: number; onChange: (w: number) => void }) {
  const drag = useRef<{ x: number; width: number } | null>(null);
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={t.file.resizeTree}
      aria-valuenow={width}
      aria-valuemin={160}
      tabIndex={0}
      className="group absolute inset-y-0 -right-4 z-10 flex w-2 cursor-col-resize touch-none justify-center outline-none"
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { x: e.clientX, width };
        document.body.style.cursor = "col-resize";
      }}
      onPointerMove={(e) => {
        if (drag.current) onChange(drag.current.width + e.clientX - drag.current.x);
      }}
      onPointerUp={() => {
        drag.current = null;
        document.body.style.cursor = "";
      }}
      onDoubleClick={() => onChange(defaultTreeWidth)}
      onKeyDown={(e) => {
        const step = e.shiftKey ? 64 : 16;
        if (e.key === "ArrowLeft") onChange(width - step);
        else if (e.key === "ArrowRight") onChange(width + step);
        else return;
        e.preventDefault();
      }}
    >
      <div className="h-full w-px bg-transparent transition-colors group-hover:bg-border group-focus-visible:bg-ring group-active:bg-ring" />
    </div>
  );
}

/** The folders above p, outermost first: "/a/b/c.txt" → "/a/", "/a/b/". */
const ancestors = (p: string) => {
  const parts = p.split("/").filter(Boolean);
  return parts.slice(0, -1).map((_, i) => "/" + parts.slice(0, i + 1).join("/") + "/");
};

/**
 * What a filter leaves in the tree. It looks only at listings already
 * loaded, the folders opened so far: each match, the folders above it
 * (opened to show it) and everything inside a matching folder. A folder
 * with no match stays too unless all of it is loaded, since its unloaded
 * parts may hold one.
 */
type Filtered = { shown: (p: string) => boolean; opened: Set<string>; any: boolean };

function useFiltered(filter: string): Filtered | null {
  const qc = useQueryClient();
  // Listings arrive as folders open; recompute when the cache changes.
  const [, setVersion] = useState(0);
  const active = filter.trim() !== "";
  useEffect(() => {
    if (!active) return;
    return qc.getQueryCache().subscribe(() => setVersion((v) => v + 1));
  }, [qc, active]);
  if (!active) return null;
  const needle = filter.trim().toLocaleLowerCase();
  const keep = new Set<string>();
  const opened = new Set<string>();
  const matchedDirs: string[] = [];
  const listings = new Map<string, Entry[]>();
  for (const [key, entries] of qc.getQueriesData<Entry[]>({ queryKey: ["dav"] })) {
    if (entries) listings.set(key[1] as string, entries);
  }
  // Whether a folder and every folder below it are listed.
  const settled = new Map<string, boolean>();
  const isSettled = (p: string): boolean => {
    let v = settled.get(p);
    if (v === undefined) {
      const entries = listings.get(p);
      v = !!entries && entries.every((e) => !e.dir || isSettled(e.path));
      settled.set(p, v);
    }
    return v;
  };
  for (const entries of listings.values()) {
    for (const e of entries) {
      if (!e.name.toLocaleLowerCase().includes(needle)) continue;
      keep.add(e.path);
      if (e.dir) matchedDirs.push(e.path);
      for (const a of ancestors(e.path)) {
        keep.add(a);
        opened.add(a);
      }
    }
  }
  return {
    shown: (p) => keep.has(p) || matchedDirs.some((d) => p !== d && p.startsWith(d)) || (p.endsWith("/") && !isSettled(p)),
    opened,
    any: keep.size > 0,
  };
}

function Tree({ current }: { current: string }) {
  const top = useListing("/");
  const link = useFilesLink();
  const [filter, setFilter] = useState("");
  const filtered = useFiltered(filter);
  return (
    <nav aria-label={t.file.tree} className="flex min-h-0 flex-1 flex-col text-sm">
      {/* The filter and the Files link stay put; only the tree scrolls. */}
      <div className="relative mb-2 shrink-0">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && setFilter("")}
          placeholder={t.file.filter}
          aria-label={t.file.filterLabel}
          className="h-8 pl-8"
        />
      </div>
      <Link
        to={link("/")}
        className={cn("block shrink-0 rounded-md px-2 py-1 font-medium hover:bg-accent", current === "/" && "bg-accent")}
      >
        {t.files}
      </Link>
      {/* Names are never cut short; long ones scroll sideways. */}
      <div className="relative mt-1 min-h-0 flex-1 overflow-auto">
        <ul className="w-max min-w-full">
          {top.data?.map((m) => (
            <TreeNode key={m.path} entry={m} current={current} depth={0} filtered={filtered} />
          ))}
        </ul>
        {filtered && !filtered.any && <p className="px-2 py-1 text-muted-foreground">{t.file.noMatches}</p>}
      </div>
    </nav>
  );
}

function TreeNode({ entry, current, depth, filtered }: { entry: Entry; current: string; depth: number; filtered: Filtered | null }) {
  const onPath = entry.dir && current.startsWith(entry.path);
  const [open, setOpen] = useState(onPath);
  // Opens when the current folder or file moves inside it (set during
  // render, as React recommends for state that follows a prop).
  const [wasOnPath, setWasOnPath] = useState(onPath);
  if (onPath !== wasOnPath) {
    setWasOnPath(onPath);
    if (onPath) setOpen(true);
  }
  // A filter opens the folders above its matches without touching what
  // the user opened; clearing it puts the tree back as it was.
  const forced = !!filtered?.opened.has(entry.path);
  const expanded = open || forced;
  const q = useListing(entry.path, entry.dir && expanded);
  const children = q.data ?? [];
  const link = useFilesLink();
  const shared = useSharedPaths();
  // Filtered-out rows are hidden, not unmounted, so they keep their open state.
  return (
    <li hidden={filtered ? !filtered.shown(entry.path) : undefined}>
      <div
        className={cn("group flex items-center rounded-md hover:bg-accent", current === entry.path && "bg-accent font-medium")}
        style={{ paddingLeft: depth * 12 }}
      >
        {entry.dir ? (
          <button
            type="button"
            className="grid size-6 shrink-0 place-items-center text-muted-foreground"
            aria-label={expanded ? t.file.collapse(entry.name) : t.file.expand(entry.name)}
            aria-expanded={expanded}
            disabled={forced}
            onClick={() => setOpen(!open)}
          >
            <ChevronRight className={cn("size-3.5 transition-transform", expanded && "rotate-90")} />
          </button>
        ) : (
          <span className="size-6 shrink-0" />
        )}
        <Link
          to={link(entry.path)}
          aria-current={current === entry.path ? "page" : undefined}
          className="flex flex-1 items-center gap-1.5 py-1 pr-2"
        >
          <EntryIcon entry={entry} open={expanded} className="size-4 shrink-0 text-muted-foreground" />
          <span className="whitespace-nowrap">{entry.name}</span>
          {shared.has(entry.path) && <SharedIcon />}
        </Link>
        {/* Pinned to the tree's right edge when it scrolls sideways; shown on hover or focus. */}
        <div
          className={cn(
            "sticky right-0 shrink-0 rounded-md bg-background opacity-0 group-hover:bg-accent group-hover:opacity-100 focus-within:opacity-100 has-data-[state=open]:opacity-100",
            current === entry.path && "bg-accent",
          )}
        >
          <EntryMenu entry={entry} size="icon-xs" />
        </div>
      </div>
      {expanded && children.length > 0 && (
        <ul>
          {children.map((d) => (
            <TreeNode key={d.path} entry={d} current={current} depth={depth + 1} filtered={filtered} />
          ))}
        </ul>
      )}
    </li>
  );
}

// ---- a folder ----

type Upload = { id: number; name: string; progress: number; error?: string; done?: boolean };
let uploadIds = 0;

type DialogState =
  | { kind: "mkdir" }
  | { kind: "transfer"; entries: Entry[] }
  | { kind: "delete"; entries: Entry[] }
  | { kind: "replace"; files: File[]; names: string[] }
  | { kind: "share"; entry: Shareable };

/** Stretches a link over its whole (relative) cell; what else is in the cell must be relative too, to stay on top. */
const cellLink = "after:absolute after:inset-0 hover:underline";

export function FolderView({ path }: { path: string }) {
  const q = useListing(path);
  const me = useMe();
  const qc = useQueryClient();
  const link = useFilesLink();
  const top = path === "/";
  const readOnly = useReadOnly(path);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const shared = useSharedPaths();
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [dragging, setDragging] = useState(false);
  const picker = useRef<HTMLInputElement>(null);

  const entries = q.data ?? [];
  const chosen = entries.filter((e) => selected.has(e.path));
  const refresh = () => qc.invalidateQueries({ queryKey: ["dav"] });
  const toggle = (p: string, on: boolean) =>
    setSelected((s) => {
      const n = new Set(s);
      if (on) n.add(p);
      else n.delete(p);
      return n;
    });

  // Uploads go one at a time, each one PUT with progress.
  const startUploads = async (files: File[]) => {
    const batch = files.map((f) => ({ id: ++uploadIds, name: f.name, progress: 0 }));
    setUploads((u) => [...u.filter((x) => !x.done), ...batch]);
    const set = (id: number, v: Partial<Upload>) => setUploads((u) => u.map((x) => (x.id === id ? { ...x, ...v } : x)));
    for (const [i, f] of files.entries()) {
      const { id } = batch[i];
      try {
        await upload(path + f.name, f, (progress) => set(id, { progress }));
        set(id, { progress: 1, done: true });
      } catch (e) {
        set(id, { error: (e as Error).message });
      }
      qc.invalidateQueries({ queryKey: ["dav", path] });
    }
  };
  const addFiles = (files: File[]) => {
    if (!files.length) return;
    const taken = new Set(entries.map((e) => e.name));
    const clash = files.filter((f) => taken.has(f.name)).map((f) => f.name);
    if (clash.length) setDialog({ kind: "replace", files, names: clash });
    else void startUploads(files);
  };
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (readOnly) return;
    const files: File[] = [];
    let folders = 0;
    for (const item of Array.from(e.dataTransfer.items)) {
      if (item.kind !== "file") continue;
      if (item.webkitGetAsEntry()?.isDirectory) folders++;
      else {
        const f = item.getAsFile();
        if (f) files.push(f);
      }
    }
    if (folders) toast.error(t.file.noFolderUpload);
    addFiles(files);
  };

  /** Runs one step per entry, then reports failures together. */
  const runAll = async (targets: Entry[], step: (e: Entry) => Promise<void>, done: string) => {
    const errors: string[] = [];
    for (const e of targets) await step(e).catch((err: Error) => errors.push(err.message));
    setSelected(new Set());
    refresh();
    if (errors.length) toast.error(errors.join("\n"));
    else toast.success(done);
  };

  const mountInfo = (name: string) => me.data?.mounts.find((m) => m.name === name);

  return (
    <div
      onDragOver={(e) => {
        if (readOnly || !e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false);
      }}
      onDrop={onDrop}
      className={cn("flex min-h-0 flex-1 flex-col rounded-lg", dragging && "outline-2 -outline-offset-2 outline-primary outline-dashed")}
    >
      <HeaderCrumbs>
        <Crumbs path={path} />
      </HeaderCrumbs>
      {/* As tall as a button even when none are shown (the top level, a read-only mount), so the table doesn't shift. */}
      {/* While items are selected, the bar holds what can be done to them instead. */}
      <div className="mb-4 flex min-h-8 shrink-0 flex-wrap items-center justify-between gap-3">
        {chosen.length > 0 ? (
          <>
            <span className="flex items-center gap-1 text-sm tabular-nums">
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={t.file.clearSelection}
                title={t.file.clearSelection}
                onClick={() => setSelected(new Set())}
              >
                <X />
              </Button>
              {t.file.selected(chosen.length)}
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                title={readOnly ? t.copyOnly : t.moveOrCopy}
                onClick={() => setDialog({ kind: "transfer", entries: chosen })}
              >
                <FolderInput /> <span className="max-sm:sr-only">{readOnly ? t.copyOnly : t.moveOrCopy}</span>
              </Button>
              {!readOnly && (
                <Button
                  variant="outline"
                  size="sm"
                  title={t.delete}
                  className="text-destructive"
                  onClick={() => setDialog({ kind: "delete", entries: chosen })}
                >
                  <Trash2 /> <span className="max-sm:sr-only">{t.delete}</span>
                </Button>
              )}
            </div>
          </>
        ) : (
          <>
            <span className="text-sm text-muted-foreground tabular-nums">{q.data && t.file.itemCount(entries.length)}</span>
            {/* Phones show the buttons as icons, so they stay on the count's line. */}
            <div className="flex gap-2">
              {/* A mount itself can't be shared, only what's in it. */}
              {path.split("/").length > 3 && (
                <Button
                  variant="outline"
                  size="sm"
                  title={t.share}
                  onClick={() => setDialog({ kind: "share", entry: { path, name: path.split("/").at(-2)!, dir: true } })}
                >
                  <Link2 /> <span className="max-sm:sr-only">{t.share}</span>
                </Button>
              )}
              {!readOnly && (
                <>
                  <Button variant="outline" size="sm" title={t.newFolder} onClick={() => setDialog({ kind: "mkdir" })}>
                    <FolderPlus /> <span className="max-sm:sr-only">{t.newFolder}</span>
                  </Button>
                  <Button size="sm" title={t.upload} onClick={() => picker.current?.click()}>
                    <Upload /> <span className="max-sm:sr-only">{t.upload}</span>
                  </Button>
                </>
              )}
              <EntryMenu entry={{ path, name: path.split("/").at(-2)!, dir: true }} onPage />
            </div>
          </>
        )}
      </div>
      <input
        ref={picker}
        type="file"
        multiple
        hidden
        onChange={(e) => {
          addFiles(Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
      />

      {uploads.length > 0 && <Uploads items={uploads} onClear={() => setUploads((u) => u.filter((x) => !x.done && !x.error))} />}

      {q.isPending ? (
        <Loading />
      ) : q.error ? (
        <p role="alert" className="text-sm text-destructive">
          {q.error.message}
        </p>
      ) : top && entries.length === 0 ? (
        <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">{t.file.noMounts}</div>
      ) : (
        // The rows scroll in the table's own box, under its column names.
        <div className="flex min-h-0 flex-col overflow-hidden rounded-md border [&>[data-slot=table-container]]:min-h-0 [&>[data-slot=table-container]]:flex-1">
          <Table>
            <TableHeader className="sticky top-0 z-10 bg-background shadow-[0_1px_0_var(--color-border)] [&_tr]:border-b-0">
              <TableRow>
                {!top && (
                  <TableHead className="w-10">
                    <Checkbox
                      aria-label={t.file.selectAll}
                      disabled={entries.length === 0}
                      checked={entries.length > 0 && chosen.length === entries.length ? true : chosen.length ? "indeterminate" : false}
                      onCheckedChange={(on) => setSelected(on === true ? new Set(entries.map((e) => e.path)) : new Set())}
                    />
                  </TableHead>
                )}
                <TableHead>{t.name}</TableHead>
                <TableHead className="hidden w-24 text-right sm:table-cell">{t.file.size}</TableHead>
                <TableHead className="hidden w-44 lg:table-cell">{t.file.modified}</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {!top && (
                <TableRow>
                  <TableCell />
                  <TableCell className="relative">
                    <Link to={link(parentOf(path))} title={t.file.parent} className={cn("flex h-8 items-center gap-2", cellLink)}>
                      <CornerLeftUp aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                      <span aria-hidden>..</span>
                      <span className="sr-only">{t.file.parent}</span>
                    </Link>
                  </TableCell>
                  <TableCell className="hidden sm:table-cell" />
                  <TableCell className="hidden lg:table-cell" />
                  <TableCell />
                </TableRow>
              )}
              {entries.map((e) => (
                <TableRow key={e.path} data-state={selected.has(e.path) ? "selected" : undefined}>
                  {!top && (
                    <TableCell>
                      <Checkbox
                        aria-label={t.file.select(e.name)}
                        checked={selected.has(e.path)}
                        onCheckedChange={(on) => toggle(e.path, on === true)}
                      />
                    </TableCell>
                  )}
                  <TableCell className="relative max-w-0">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <Link to={link(e.path)} className={cn("flex min-w-0 items-center gap-2", cellLink)}>
                        <EntryIcon entry={e} className="size-4 shrink-0 text-muted-foreground" />
                        <span className="truncate">{e.name}</span>
                        {top && mountInfo(e.name)?.readOnly && <Badge variant="secondary">{t.readOnlyTag}</Badge>}
                      </Link>
                      {shared.has(e.path) && (
                        <button
                          type="button"
                          className="relative grid size-6 shrink-0 place-items-center rounded-md hover:bg-accent"
                          title={t.file.manageLinks}
                          onClick={() => setDialog({ kind: "share", entry: e })}
                        >
                          <SharedIcon />
                        </button>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="hidden text-right text-muted-foreground tabular-nums sm:table-cell">
                    {e.dir ? "" : formatSize(e.size)}
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground lg:table-cell">{e.dir ? "" : formatTime(e.modified)}</TableCell>
                  <TableCell>
                    <EntryMenu entry={e} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {entries.length === 0 && (
            <p className="border-t p-10 text-center text-sm text-muted-foreground">{readOnly ? t.file.empty : t.file.emptyDrop}</p>
          )}
        </div>
      )}

      {dialog?.kind === "share" && <ShareDialog entry={dialog.entry} onClose={() => setDialog(null)} />}
      {dialog?.kind === "mkdir" && (
        <NameDialog
          title={t.newFolder}
          action={t.create}
          taken={entries.map((e) => e.name)}
          onClose={() => setDialog(null)}
          onSubmit={async (name) => {
            await mkcol(path + name + "/");
            refresh();
          }}
        />
      )}
      {dialog?.kind === "transfer" && (
        <DestinationDialog
          entries={dialog.entries}
          from={path}
          canMove={!readOnly}
          onClose={() => setDialog(null)}
          onPick={(kind, dest) => {
            const targets = dialog.entries;
            setDialog(null);
            const method = kind === "move" ? "MOVE" : "COPY";
            void runAll(
              targets,
              (e) => transfer(method, e.path, dest + e.name + (e.dir ? "/" : "")),
              t.file[kind === "move" ? "movedTo" : "copiedTo"](dest),
            );
          }}
        />
      )}
      <Confirm
        open={dialog?.kind === "delete"}
        onOpenChange={(o) => !o && setDialog(null)}
        title={
          dialog?.kind === "delete" && dialog.entries.length === 1
            ? t.deleteNamed(dialog.entries[0].name)
            : t.file.deleteMany(dialog?.kind === "delete" ? dialog.entries.length : 0)
        }
        description={dialog?.kind === "delete" && dialog.entries.some((e) => e.dir) ? t.file.deleteFolderText : t.file.deleteText}
        action={t.delete}
        onConfirm={() => dialog?.kind === "delete" && void runAll(dialog.entries, (e) => remove(e.path), t.deleted)}
      />
      <Confirm
        open={dialog?.kind === "replace"}
        onOpenChange={(o) => !o && setDialog(null)}
        title={
          dialog?.kind === "replace" && dialog.names.length === 1
            ? t.file.replaceOne(dialog.names[0])
            : t.file.replaceMany(dialog?.kind === "replace" ? dialog.names.length : 0)
        }
        description={
          dialog?.kind === "replace" ? (
            <>
              {t.file.replaceText} <span className="break-all">{dialog.names.join(", ")}</span>
            </>
          ) : null
        }
        action={t.file.replace}
        onConfirm={() => dialog?.kind === "replace" && void startUploads(dialog.files)}
      />
    </div>
  );
}

function Uploads({ items, onClear }: { items: Upload[]; onClear: () => void }) {
  const finished = items.every((x) => x.done || x.error);
  return (
    <div className="mb-3 max-h-40 shrink-0 overflow-y-auto rounded-md border px-3 py-2 text-sm">
      <div className="mb-1 flex items-center justify-between">
        <span className="font-medium">{t.file.uploads}</span>
        {finished && (
          <Button variant="ghost" size="xs" onClick={onClear}>
            {t.file.clear}
          </Button>
        )}
      </div>
      <ul className="grid gap-1.5">
        {items.map((u) => (
          <li key={u.id} className="grid gap-1">
            <div className="flex justify-between gap-2">
              <span className="truncate">{u.name}</span>
              <span className={cn("shrink-0 tabular-nums", u.error ? "text-destructive" : "text-muted-foreground")}>
                {u.error ? t.file.failed : u.done ? t.done : `${Math.round(u.progress * 100)}%`}
              </span>
            </div>
            {u.error ? (
              <p className="text-xs break-words text-destructive">{u.error}</p>
            ) : (
              !u.done && (
                <progress
                  value={u.progress}
                  aria-label={t.file.uploading(u.name)}
                  className="block h-1 w-full appearance-none overflow-hidden rounded bg-muted [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:bg-primary"
                />
              )
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Marks a file or folder that has a share link. */
function SharedIcon() {
  return (
    <>
      <Link2 aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
      <span className="sr-only">{t.file.shared}</span>
    </>
  );
}

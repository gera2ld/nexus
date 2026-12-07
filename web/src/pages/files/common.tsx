import { useQuery } from "@tanstack/react-query";
import {
  ChevronRight,
  Layers,
  File,
  FileArchive,
  FileBraces,
  FileCode,
  FileImage,
  FileMusic,
  FilePlay,
  FileSpreadsheet,
  FileTerminal,
  FileText,
  Folder,
  type LucideIcon,
  type LucideProps,
} from "lucide-react";
import { Fragment, useSyncExternalStore } from "react";
import { Link } from "react-router";
import { list, mountOf } from "@/api/dav";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { t } from "@/i18n";
import { useAuth } from "@/lib/auth";
import { useMe } from "@/hooks/queries";
import { MountIcon } from "@/lib/storage";
import { kindOf } from "./kinds";

/** A folder's listing, cached under ["dav", p]. */
export const useListing = (p: string, enabled = true) => useQuery({ queryKey: ["dav", p], queryFn: () => list(p), enabled, retry: false });

/** The app's address for a path below /dav/files/{uid}: /files/{uid}/…. */
export function useFilesLink() {
  const { account } = useAuth();
  return (p: string) => `/files/${account!.id}` + p.split("/").map(encodeURIComponent).join("/");
}

/** Whether writes are refused at p: the top level and read-only mounts. */
export function useReadOnly(p: string) {
  const me = useMe();
  const mount = mountOf(p);
  if (!mount) return true;
  return !!me.data?.mounts.find((m) => m.name === mount)?.readOnly;
}

// Wide screens have room for more of a path.
const wide = matchMedia("(min-width: 1024px)");
const onWide = (changed: () => void) => {
  wide.addEventListener("change", changed);
  return () => wide.removeEventListener("change", changed);
};
const useWide = () => useSyncExternalStore(onWide, () => wide.matches);

/** A part of a path: its name, and where it is (folders end in /). */
type Step = { name: string; path: string; dir: boolean };

/**
 * mount › … › name for path, on one line with names cut to fit, each with
 * the tree's icon; the last part isn't a link. The top level has no part
 * of its own: the logo goes there, and a picker gets an "All mounts"
 * button. Of the folders above the last part, head are shown first and
 * tail last (by default 1 and, on wide screens, 2); the ones between
 * collapse into a "…" menu. Each folder opens on the Files page, or with
 * onPick, is handed to it (a folder picker).
 */
export function Crumbs({ path, onPick, head = 1, tail }: { path: string; onPick?: (path: string) => void; head?: number; tail?: number }) {
  const link = useFilesLink();
  const roomy = useWide();
  const parts = path.split("/").filter(Boolean);
  const all: Step[] = parts.map((name, i) => {
    const dir = i < parts.length - 1 || path.endsWith("/");
    return { name, dir, path: "/" + parts.slice(0, i + 1).join("/") + (dir ? "/" : "") };
  });
  const current = all.at(-1);
  const above = all.slice(0, -1);
  const before = Math.max(0, head);
  const after = Math.max(0, tail ?? (roomy ? 2 : 0));
  // A "…" hiding one folder would take as much room as the folder.
  const collapse = above.length - before - after > 1;
  const first = collapse ? above.slice(0, before) : above;
  const hidden = collapse ? above.slice(before, above.length - after) : [];
  const near = collapse ? above.slice(above.length - after) : [];

  const icon = (x: Step) => <EntryIcon entry={x} className="size-3.5 shrink-0" />;
  // The folders after "…" give way before the name (a weight under 1 on the name instead would
  // leave it overflowing once they reach their minimum); the ones before it, capped, keep their names.
  const step = (x: Step, shrink: string) => {
    const className = `flex max-w-40 min-w-[calc(3ch+1.25rem)] ${shrink} items-center gap-1 text-muted-foreground hover:text-foreground`;
    const inner = (
      <>
        {icon(x)}
        <span className="truncate">{x.name}</span>
      </>
    );
    return onPick ? (
      <button type="button" title={x.name} className={className} onClick={() => onPick(x.path)}>
        {inner}
      </button>
    ) : (
      <Link to={link(x.path)} title={x.name} className={className}>
        {inner}
      </Link>
    );
  };
  const sep = <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />;
  const steps = (folders: Step[], shrink: string) =>
    folders.map((x) => (
      <Fragment key={x.path}>
        {step(x, shrink)}
        {sep}
      </Fragment>
    ));

  return (
    <nav aria-label={t.file.folder} className="flex min-w-0 items-center gap-1 text-sm">
      {onPick && (
        <>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={t.file.allMounts}
            title={t.file.allMounts}
            className="shrink-0 text-muted-foreground"
            disabled={!current}
            onClick={() => onPick("/")}
          >
            <Layers />
          </Button>
          {current && sep}
        </>
      )}
      {!onPick && !current && <span className="font-medium">{t.files}</span>}
      {steps(first, "shrink-0")}
      {hidden.length > 0 && (
        <>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={t.file.moreFolders(hidden.length)}
                className="shrink-0 text-muted-foreground"
              >
                …
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="max-w-[calc(100vw-2rem)]">
              {hidden.map((x) => {
                const inner = (
                  <>
                    <EntryIcon entry={x} />
                    <span className="truncate">{x.name}</span>
                  </>
                );
                return onPick ? (
                  <DropdownMenuItem key={x.path} onSelect={() => onPick(x.path)}>
                    {inner}
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem key={x.path} asChild>
                    <Link to={link(x.path)}>{inner}</Link>
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>
          {sep}
        </>
      )}
      {steps(near, "shrink-[5]")}
      {current && (
        <span className="flex min-w-0 items-center gap-1 font-medium" title={current.name}>
          {icon(current)}
          <span className="truncate">{current.name}</span>
        </span>
      )}
    </nav>
  );
}

const byExtension: [RegExp, LucideIcon][] = [
  [/\.(png|jpe?g|gif|webp|avif|heic|bmp|ico|svg|tiff?)$/i, FileImage],
  [/\.(mp4|m4v|mov|mkv|webm|avi)$/i, FilePlay],
  [/\.(mp3|m4a|aac|flac|ogg|opus|wav)$/i, FileMusic],
  [/\.(csv|tsv|xlsx?|ods|numbers)$/i, FileSpreadsheet],
  [/\.(zip|tar|gz|tgz|bz2|xz|zst|7z|rar)$/i, FileArchive],
  [/\.(json|jsonl|ndjson|ya?ml|toml|xml|ini|conf)$/i, FileBraces],
  [/\.(sh|bash|zsh|fish|ps1|bat)$/i, FileTerminal],
  [/\.(js|mjs|cjs|ts|tsx|jsx|go|py|rs|java|kt|swift|c|h|cc|cpp|hpp|cs|rb|php|lua|sql|css|scss|html?|vue|svelte)$/i, FileCode],
  [/\.(txt|md|markdown|rst|org|pdf|docx?|odt|rtf|pages|epub)$/i, FileText],
];

const byKind: Partial<Record<ReturnType<typeof kindOf>, LucideIcon>> = {
  image: FileImage,
  video: FilePlay,
  audio: FileMusic,
  pdf: FileText,
  markdown: FileText,
  html: FileCode,
  table: FileSpreadsheet,
  text: FileText,
};

/**
 * The icon for an entry, the same wherever entries are listed: a mount's
 * storage, a folder, or a file by its kind (its extension, else its type).
 */
export function EntryIcon({ entry: e, ...props }: { entry: { path: string; name: string; dir: boolean; type?: string } } & LucideProps) {
  const me = useMe();
  if (e.dir && e.path.split("/").filter(Boolean).length === 1)
    return <MountIcon {...props} type={me.data?.mounts.find((m) => m.name === e.name)?.type} />;
  if (e.dir) return <Folder {...props} />;
  const Icon = byExtension.find(([re]) => re.test(e.name))?.[1] ?? byKind[kindOf(e.type ?? "", e.name)] ?? File;
  return <Icon {...props} />;
}

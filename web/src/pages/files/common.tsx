import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Folder } from "lucide-react";
import { Fragment } from "react";
import { Link } from "react-router";
import { list, mountOf } from "@/api/dav";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { useMe } from "@/hooks/queries";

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

/** A folder above in a path, and where it is. */
type Step = { name: string; path: string };

/**
 * Files › … › name for path, on one line with names cut to fit; the last
 * part isn't a link. Of the folders above it, ancestors are shown: the top
 * one, then the nearest; the ones between collapse into a "…" menu. Each
 * folder above opens on the Files page, or with onPick, is handed to it (a
 * folder picker).
 */
export function Crumbs({ path, onPick, ancestors = 1 }: { path: string; onPick?: (path: string) => void; ancestors?: number }) {
  const link = useFilesLink();
  const parts = path.split("/").filter(Boolean);
  if (!parts.length) return <span className="text-sm font-medium">Files</span>;
  const name = parts.at(-1)!;
  const above: Step[] = [
    { name: "Files", path: "/" },
    ...parts.slice(0, -1).map((n, i) => ({ name: n, path: "/" + parts.slice(0, i + 1).join("/") + "/" })),
  ];
  const keep = Math.max(1, ancestors);
  // A "…" hiding one folder would take as much room as the folder.
  const collapse = above.length > keep + 1;
  const first = collapse ? above.slice(0, 1) : above;
  const hidden = collapse ? above.slice(1, above.length - (keep - 1)) : [];
  const near = collapse ? above.slice(above.length - (keep - 1)) : [];

  const step = (s: Step) => {
    const top = s.path === "/";
    // Folders give way first: a weight under 1 on the name instead would leave it overflowing once they reach their minimum.
    const className = cn("max-w-40 min-w-[3ch] truncate text-muted-foreground hover:text-foreground", top ? "shrink-0" : "shrink-[5]");
    return onPick ? (
      <button type="button" title={s.name} className={className} onClick={() => onPick(s.path)}>
        {s.name}
      </button>
    ) : (
      <Link to={link(s.path)} title={s.name} className={className}>
        {s.name}
      </Link>
    );
  };
  const sep = <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />;
  const steps = (folders: Step[]) =>
    folders.map((s) => (
      <Fragment key={s.path}>
        {step(s)}
        {sep}
      </Fragment>
    ));

  return (
    <nav aria-label="Folder" className="flex min-w-0 items-center gap-1 text-sm">
      {steps(first)}
      {hidden.length > 0 && (
        <>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={`${hidden.length} more folders`}
                className="shrink-0 text-muted-foreground"
              >
                …
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="max-w-[calc(100vw-2rem)]">
              {hidden.map((s) => {
                const inner = (
                  <>
                    <Folder />
                    <span className="truncate">{s.name}</span>
                  </>
                );
                return onPick ? (
                  <DropdownMenuItem key={s.path} onSelect={() => onPick(s.path)}>
                    {inner}
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem key={s.path} asChild>
                    <Link to={link(s.path)}>{inner}</Link>
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>
          {sep}
        </>
      )}
      {steps(near)}
      <span className="min-w-0 truncate font-medium" title={name}>
        {name}
      </span>
    </nav>
  );
}

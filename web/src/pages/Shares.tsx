import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  ExternalLink,
  FileDown,
  Link2,
  List,
  Lock,
  MoreHorizontal,
  Pencil,
  Trash2,
} from "lucide-react";
import { useRef, useState } from "react";
import { Link } from "react-router";
import { api, unwrap, type Share } from "@/api/client";
import { Confirm } from "@/components/Confirm";
import { Loading, PageHeader } from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { copy } from "@/hooks/use-copy";
import { useAction, useShares } from "@/hooks/queries";
import { t } from "@/i18n";
import { useAuth } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { EntryIcon } from "@/pages/files/common";
import { isExpired, sharedPath as where, ShareDialog, ShareForm, type Shareable } from "@/pages/files/ShareDialog";

const PAGE = 20;

/** The address to hand out: a file's viewer, or a folder's site or listing. */
const linkOf = (s: Share) => s.viewUrl || s.url;

/** A shared file or folder and its links, newest link first. */
type Entry = Shareable & { links: Share[]; lastAccess: string };

/** Groups links by what they share, in the order of each one's newest link. */
function byEntry(list: Share[]): Entry[] {
  const out = new Map<string, Entry>();
  for (const s of list) {
    const path = where(s);
    let e = out.get(path);
    if (!e) {
      e = { path, dir: s.dir, name: path.replace(/\/$/, "").split("/").pop()!, links: [], lastAccess: "" };
      out.set(path, e);
    }
    e.links.push(s);
    if (s.lastAccess > e.lastAccess) e.lastAccess = s.lastAccess;
  }
  return [...out.values()];
}

/** Every share link of the account. Links are made from the Files page. */
export function Shares() {
  const { account } = useAuth();
  const list = useShares();
  const [page, setPage] = useState(0);
  const [editing, setEditing] = useState<Share | null>(null);
  const [deleting, setDeleting] = useState<Share | null>(null);
  const [managing, setManaging] = useState<Entry | null>(null);
  const remove = useAction((id: string) => unwrap(api.DELETE("/shares/{id}", { params: { path: { id } } })), ["shares"], t.shares.deleted);

  const all = byEntry(list.data ?? []);
  const pages = Math.max(1, Math.ceil(all.length / PAGE));
  // Deleting the last link of the last page moves back a page.
  const at = Math.min(page, pages - 1);
  const shown = all.slice(at * PAGE, (at + 1) * PAGE);

  return (
    <>
      <PageHeader title={t.shareLinks} icon={Link2} description={t.shares.description} />
      {!list.data ? (
        <Loading error={list.error} />
      ) : all.length === 0 ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">{t.shares.none}</p>
      ) : (
        <>
          <div className="rounded-lg border">
            <Table className="table-fixed">
              <TableHeader>
                <TableRow>
                  <TableHead>{t.shares.shares}</TableHead>
                  <TableHead className="w-24">{t.shares.limits}</TableHead>
                  <TableHead className="hidden w-44 md:table-cell">{t.shares.lastOpened}</TableHead>
                  <TableHead className="w-24">
                    <span className="sr-only">{t.shares.actions}</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.map((e) => {
                  const [s] = e.links;
                  const many = e.links.length > 1;
                  const expired = e.links.filter(isExpired).length;
                  // Nothing opens it anymore: the row fades, the links are kept.
                  const dead = expired === e.links.length;
                  return (
                    <TableRow key={e.path} className={dead ? "text-muted-foreground" : undefined}>
                      <TableCell>
                        <Link
                          to={`/files/${account?.id}${e.path}`}
                          title={e.path}
                          className={`flex min-w-0 items-center gap-2 hover:underline ${dead ? "" : "font-medium"}`}
                        >
                          <EntryIcon entry={e} className="size-4 shrink-0" />
                          <ShortPath path={e.path} />
                        </Link>
                      </TableCell>
                      <TableCell>
                        {many ? (
                          <span className="grid text-muted-foreground">
                            <span>{t.shares.linkCount(e.links.length)}</span>
                            {expired > 0 && (
                              <span className="text-destructive">{dead ? t.shares.allExpired : t.shares.someExpired(expired)}</span>
                            )}
                          </span>
                        ) : (
                          <Limits share={s} />
                        )}
                      </TableCell>
                      <TableCell className="hidden text-muted-foreground md:table-cell">
                        {e.lastAccess ? formatDate(e.lastAccess) : t.never}
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap">
                        {many ? (
                          <Button variant="ghost" size="sm" onClick={() => setManaging(e)}>
                            <Link2 /> {t.shares.links}
                          </Button>
                        ) : (
                          <>
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={t.shares.copyLink}
                              title={t.shares.copyLink}
                              onClick={() => copy(linkOf(s), t.shares.linkCopied)}
                            >
                              <Copy />
                            </Button>
                            <ShareMenu
                              share={s}
                              onManage={() => setManaging(e)}
                              onEdit={() => setEditing(s)}
                              onDelete={() => setDeleting(s)}
                            />
                          </>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
          {pages > 1 && (
            <nav aria-label={t.shares.pages} className="mt-3 flex items-center justify-end gap-2 text-sm text-muted-foreground">
              <span>{t.shares.range(at * PAGE + 1, at * PAGE + shown.length, all.length)}</span>
              <Button variant="outline" size="icon" aria-label={t.shares.previousPage} disabled={at === 0} onClick={() => setPage(at - 1)}>
                <ChevronLeft />
              </Button>
              <Button
                variant="outline"
                size="icon"
                aria-label={t.shares.nextPage}
                disabled={at >= pages - 1}
                onClick={() => setPage(at + 1)}
              >
                <ChevronRight />
              </Button>
            </nav>
          )}
        </>
      )}

      {managing && <ShareDialog entry={managing} onClose={() => setManaging(null)} />}
      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="break-all">{editing && t.shares.editTitle(where(editing))}</DialogTitle>
          </DialogHeader>
          {editing && <ShareForm share={editing} onDone={() => setEditing(null)} onCancel={() => setEditing(null)} />}
        </DialogContent>
      </Dialog>
      <Confirm
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={t.shares.deleteTitle}
        description={t.shares.deleteText}
        action={t.delete}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
      />
    </>
  );
}

/**
 * A path that keeps its last name whole: the folders before it shrink to
 * "…" first ("/docs/a/very/long/pa…/report.md").
 */
function ShortPath({ path }: { path: string }) {
  const trimmed = path.replace(/\/$/, "");
  const cut = trimmed.lastIndexOf("/") + 1;
  const tail = path.slice(cut);
  return (
    <span className="flex min-w-0">
      <span className="truncate">{path.slice(0, cut)}</span>
      <span className="shrink-0 whitespace-nowrap">{tail}</span>
    </span>
  );
}

/** What limits a link, as icons with their meaning in a title. */
function Limits({ share: s }: { share: Share }) {
  if (isExpired(s))
    return (
      <span className="text-destructive" title={t.shares.stopped(formatDate(s.expires))}>
        {t.shares.expired}
      </span>
    );
  const items = [
    s.hasPassword && { icon: Lock, label: t.shares.hasPassword },
    s.expires && { icon: Clock, label: t.shares.stops(formatDate(s.expires)) },
    s.dir && s.listing && { icon: List, label: t.shares.listsFiles },
  ].filter((x) => !!x);
  if (!items.length) return <span className="text-muted-foreground">—</span>;
  return (
    <span className="flex gap-2 text-muted-foreground">
      {items.map(({ icon: Icon, label }) => (
        <span key={label} title={label}>
          <Icon className="size-4" aria-hidden />
          <span className="sr-only">{label}</span>
        </span>
      ))}
    </span>
  );
}

function ShareMenu({
  share: s,
  onManage,
  onEdit,
  onDelete,
}: {
  share: Share;
  onManage: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  // A dialog opens once the menu has closed and given focus back.
  const pending = useRef<(() => void) | null>(null);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={t.shares.moreActions}>
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        onCloseAutoFocus={(ev) => {
          const open = pending.current;
          pending.current = null;
          if (open) {
            ev.preventDefault();
            open();
          }
        }}
      >
        <DropdownMenuItem asChild>
          <a href={linkOf(s)} target="_blank" rel="noreferrer">
            <ExternalLink /> {t.shares.openLink}
          </a>
        </DropdownMenuItem>
        {s.viewUrl && (
          <DropdownMenuItem onSelect={() => copy(s.url, t.shares.fileLinkCopied)}>
            <FileDown /> {t.shares.copyFileLink}
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => (pending.current = onEdit)}>
          <Pencil /> {t.edit}
        </DropdownMenuItem>
        <DropdownMenuItem variant="destructive" onSelect={() => (pending.current = onDelete)}>
          <Trash2 /> {t.delete}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => (pending.current = onManage)}>
          <Link2 /> {t.shares.allLinks}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

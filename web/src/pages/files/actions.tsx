import { useQueryClient } from "@tanstack/react-query";
import { ExternalLink, FolderInput, FolderPlus, Link2, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import { badName, mkcol, mountOf, parentOf, rawPath, remove, transfer, type Entry } from "@/api/dav";
import { Confirm } from "@/components/Confirm";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useMe } from "@/hooks/queries";
import { t } from "@/i18n";
import { Crumbs, EntryIcon, useFilesLink, useListing, useReadOnly } from "./common";
import { ShareDialog } from "./ShareDialog";

/** What the actions need to know about a file or folder. */
export type Item = Pick<Entry, "path" | "name" | "dir">;

/**
 * The … menu for one file or folder, with its dialogs: Raw, Share, New
 * folder, Rename, Move, Copy, Delete. A mount itself can't be changed or
 * shared: its menu only has New folder, and none when it is read-only. When the page shows the item or something
 * inside it, a rename or move follows it and a delete goes up to its folder.
 */
export function EntryMenu({
  entry: e,
  size = "icon-sm",
  onPage = false,
}: {
  entry: Item;
  size?: "icon-sm" | "icon-xs";
  /** Beside the page's own buttons: outlined like them, without the Share and Raw they already offer. */
  onPage?: boolean;
}) {
  const [dialog, setDialog] = useState<"mkdir" | "rename" | "transfer" | "delete" | "share" | null>(null);
  const readOnly = useReadOnly(e.path);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const link = useFilesLink();
  const params = useParams();
  const parent = parentOf(e.path);
  const siblings = useListing(parent, dialog === "rename");
  const inside = useListing(e.path, dialog === "mkdir");
  const depth = e.path.split("/").filter(Boolean).length;
  const isMount = depth === 1;
  if (depth === 0 || (isMount && readOnly)) return null;

  const current = "/" + (params["*"] ?? "");
  const showing = current === e.path || current + "/" === e.path || (e.dir && current.startsWith(e.path));
  const slash = e.dir ? "/" : "";
  const done = (to?: string) => {
    if (showing) navigate(link(to === undefined ? parent : to + current.slice(e.path.length)));
    void qc.invalidateQueries({ queryKey: ["dav"] });
  };
  const close = () => setDialog(null);

  return (
    <>
      <RowMenu
        entry={e}
        readOnly={readOnly}
        size={size}
        onPage={onPage}
        isMount={isMount}
        onMkdir={() => setDialog("mkdir")}
        onRename={() => setDialog("rename")}
        onTransfer={() => setDialog("transfer")}
        onDelete={() => setDialog("delete")}
        onShare={() => setDialog("share")}
      />
      {dialog === "share" && <ShareDialog entry={e} onClose={close} />}
      {dialog === "mkdir" && (
        <NameDialog
          title={t.newFolder}
          action={t.create}
          taken={(inside.data ?? []).map((s) => s.name)}
          onClose={close}
          onSubmit={async (name) => {
            const to = e.path + name + "/";
            await mkcol(to);
            // Show the new folder, which also opens the tree down to it.
            navigate(link(to));
            void qc.invalidateQueries({ queryKey: ["dav"] });
          }}
        />
      )}
      {dialog === "rename" && (
        <NameDialog
          title={t.file.renameTitle(e.name)}
          action={t.rename}
          initial={e.name}
          taken={(siblings.data ?? []).map((s) => s.name).filter((n) => n !== e.name)}
          onClose={close}
          onSubmit={async (name) => {
            if (name === e.name) return;
            const to = parent + name + slash;
            await transfer("MOVE", e.path, to);
            done(to);
          }}
        />
      )}
      {dialog === "transfer" && (
        <DestinationDialog
          entries={[e]}
          from={parent}
          canMove={!readOnly}
          onClose={close}
          onPick={(kind, dest) => {
            close();
            const to = dest + e.name + slash;
            transfer(kind === "move" ? "MOVE" : "COPY", e.path, to).then(
              () => {
                if (kind === "move") done(to);
                else void qc.invalidateQueries({ queryKey: ["dav"] });
                toast.success(t.file[kind === "move" ? "movedTo" : "copiedTo"](dest));
              },
              (err: Error) => toast.error(err.message),
            );
          }}
        />
      )}
      <Confirm
        open={dialog === "delete"}
        onOpenChange={(o) => !o && close()}
        title={t.deleteNamed(e.name)}
        description={e.dir ? t.file.deleteFolderText : t.file.deleteText}
        action={t.delete}
        onConfirm={() =>
          remove(e.path).then(
            () => {
              done();
              toast.success(t.deleted);
            },
            (err: Error) => toast.error(err.message),
          )
        }
      />
    </>
  );
}

function RowMenu(props: {
  entry: Item;
  readOnly: boolean;
  size: "icon-sm" | "icon-xs";
  onPage: boolean;
  isMount: boolean;
  onMkdir: () => void;
  onRename: () => void;
  onTransfer: () => void;
  onDelete: () => void;
  onShare: () => void;
}) {
  const { entry: e, readOnly } = props;
  // Dialogs open once the menu has closed: while it closes, the menu still
  // holds focus and would pull it out of the dialog's name field.
  const pending = useRef<(() => void) | null>(null);
  const dialog = (open: () => void) => () => {
    pending.current = open;
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant={props.onPage ? "outline" : "ghost"} size={props.size} aria-label={t.file.actionsFor(e.name)}>
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="max-w-72"
        onCloseAutoFocus={(ev) => {
          const open = pending.current;
          pending.current = null;
          if (open) {
            ev.preventDefault();
            open();
          }
        }}
      >
        {/* In full: lists and the header cut long names, and phones have no tooltips. */}
        <DropdownMenuLabel className="wrap-anywhere">{e.name}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {props.isMount && (
          <DropdownMenuItem onSelect={dialog(props.onMkdir)}>
            <FolderPlus /> {t.newFolder}
          </DropdownMenuItem>
        )}
        {!props.isMount && !e.dir && !props.onPage && (
          <>
            <DropdownMenuItem asChild>
              <a href={rawPath(e.path)} target="_blank" rel="noreferrer">
                <ExternalLink /> {t.raw}
              </a>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
          </>
        )}
        {!props.isMount && !props.onPage && (
          <>
            <DropdownMenuItem onSelect={dialog(props.onShare)}>
              <Link2 /> {t.share}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
          </>
        )}
        {!props.isMount && e.dir && !readOnly && !props.onPage && (
          <>
            <DropdownMenuItem onSelect={dialog(props.onMkdir)}>
              <FolderPlus /> {t.newFolder}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
          </>
        )}
        {!props.isMount && !readOnly && (
          <DropdownMenuItem onSelect={dialog(props.onRename)}>
            <Pencil /> {t.rename}
          </DropdownMenuItem>
        )}
        {!props.isMount && (
          <DropdownMenuItem onSelect={dialog(props.onTransfer)}>
            <FolderInput /> {readOnly ? t.copyOnly : t.moveOrCopy}
          </DropdownMenuItem>
        )}
        {!props.isMount && !readOnly && (
          <DropdownMenuItem variant="destructive" onSelect={dialog(props.onDelete)}>
            <Trash2 /> {t.delete}
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function NameDialog(props: {
  title: string;
  action: string;
  initial?: string;
  taken: string[];
  onClose: () => void;
  onSubmit: (name: string) => Promise<void>;
}) {
  const [name, setName] = useState(props.initial ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const n = name.trim();
    const bad = badName(n) || (props.taken.includes(n) ? t.file.nameTaken : "");
    if (bad) return setError(bad);
    setBusy(true);
    try {
      await props.onSubmit(n);
      props.onClose();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && props.onClose()}>
      <DialogContent
        onOpenAutoFocus={(e) => {
          // Select the name without its extension, as file managers do.
          e.preventDefault();
          const el = input.current!;
          el.focus();
          const dot = el.value.lastIndexOf(".");
          el.setSelectionRange(0, dot > 0 ? dot : el.value.length);
        }}
      >
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{props.title}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="name">{t.name}</Label>
            <Input
              id="name"
              ref={input}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError("");
              }}
              aria-invalid={!!error}
            />
            {error && <p className="text-sm text-destructive">{error}</p>}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={props.onClose}>
              {t.cancel}
            </Button>
            <Button type="submit" disabled={busy}>
              {props.action}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Picks the folder to move or copy into, then Move here or Copy here. The
 * destination can't be the top level, a read-only mount, the items' own
 * folder, or inside a folder being moved.
 */
export function DestinationDialog(props: {
  entries: Item[];
  from: string;
  /** False when the items are in a read-only mount: they can only be copied. */
  canMove: boolean;
  onClose: () => void;
  onPick: (kind: "move" | "copy", dest: string) => void;
}) {
  const [at, setAt] = useState(props.from);
  const q = useListing(at);
  const me = useMe();
  const readOnly = !mountOf(at) || !!me.data?.mounts.find((m) => m.name === mountOf(at))?.readOnly;
  // A folder can't go inside itself, and nothing goes onto itself.
  const blocked = readOnly || at === props.from || props.entries.some((e) => e.dir && at.startsWith(e.path));
  const n = props.entries.length;
  const name = props.entries[0].name;
  const title = props.canMove
    ? n === 1
      ? t.file.moveOrCopyOne(name)
      : t.file.moveOrCopyMany(n)
    : n === 1
      ? t.file.copyOne(name)
      : t.file.copyMany(n);
  return (
    <Dialog open onOpenChange={(o) => !o && props.onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="break-all">{title}</DialogTitle>
          <DialogDescription>{t.file.chooseFolder}</DialogDescription>
        </DialogHeader>
        {/* Every folder above is a step back up. */}
        <Crumbs path={at} onPick={setAt} tail={0} />
        <div className="h-72 overflow-y-auto rounded-md border">
          {q.isPending ? (
            <p className="p-4 text-sm text-muted-foreground">{t.listing}</p>
          ) : q.error ? (
            <p className="p-4 text-sm text-destructive">{q.error.message}</p>
          ) : (
            <ul className="divide-y text-sm">
              {q.data
                .filter((e) => e.dir)
                .map((e) => (
                  <li key={e.path}>
                    <button
                      type="button"
                      className="flex w-full min-w-0 items-center gap-2 px-3 py-2 text-left hover:bg-accent"
                      onClick={() => setAt(e.path)}
                    >
                      <EntryIcon entry={e} className="size-4 shrink-0 text-muted-foreground" />
                      <span className="truncate">{e.name}</span>
                    </button>
                  </li>
                ))}
              {q.data.every((e) => !e.dir) && <li className="p-4 text-muted-foreground">{t.file.noFolders}</li>}
            </ul>
          )}
        </div>
        {readOnly && at !== "/" && <p className="text-sm text-muted-foreground">{t.file.mountReadOnly}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={props.onClose}>
            {t.cancel}
          </Button>
          <Button variant={props.canMove ? "outline" : "default"} disabled={blocked} onClick={() => props.onPick("copy", at)}>
            {t.file.copyHere}
          </Button>
          {props.canMove && (
            <Button disabled={blocked} onClick={() => props.onPick("move", at)}>
              {t.file.moveHere}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

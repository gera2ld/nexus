import { useQueryClient } from "@tanstack/react-query";
import { ArrowUp, Copy, ExternalLink, Folder, FolderInput, Link2, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import { badName, mountOf, parentOf, rawPath, remove, transfer, type Entry } from "@/api/dav";
import { Confirm } from "@/components/Confirm";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useMe } from "@/hooks/queries";
import { MountIcon } from "@/lib/storage";
import { useFilesLink, useListing, useReadOnly } from "./common";
import { ShareDialog } from "./ShareDialog";

/** What the actions need to know about a file or folder. */
export type Item = Pick<Entry, "path" | "name" | "dir">;

/**
 * The … menu for one file or folder, with its dialogs: Raw, Share, Rename,
 * Move, Copy, Delete. None for the top level or a mount itself, which
 * can't be changed or shared. When the page shows the item or something
 * inside it, a rename or move follows it and a delete goes up to its folder.
 */
export function EntryMenu({ entry: e, size = "icon-sm" }: { entry: Item; size?: "icon-sm" | "icon-xs" }) {
  const [dialog, setDialog] = useState<"rename" | "move" | "copy" | "delete" | "share" | null>(null);
  const readOnly = useReadOnly(e.path);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const link = useFilesLink();
  const params = useParams();
  const parent = parentOf(e.path);
  const siblings = useListing(parent, dialog === "rename");
  if (e.path.split("/").filter(Boolean).length < 2) return null;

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
        onRename={() => setDialog("rename")}
        onMove={() => setDialog("move")}
        onCopy={() => setDialog("copy")}
        onDelete={() => setDialog("delete")}
        onShare={() => setDialog("share")}
      />
      {dialog === "share" && <ShareDialog entry={e} onClose={close} />}
      {dialog === "rename" && (
        <NameDialog
          title={`Rename ${e.name}`}
          action="Rename"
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
      {(dialog === "move" || dialog === "copy") && (
        <DestinationDialog
          kind={dialog}
          entries={[e]}
          from={parent}
          onClose={close}
          onPick={(dest) => {
            const kind = dialog;
            close();
            const to = dest + e.name + slash;
            transfer(kind === "move" ? "MOVE" : "COPY", e.path, to).then(
              () => {
                if (kind === "move") done(to);
                else void qc.invalidateQueries({ queryKey: ["dav"] });
                toast.success(`${kind === "move" ? "Moved" : "Copied"} to ${dest}`);
              },
              (err: Error) => toast.error(err.message),
            );
          }}
        />
      )}
      <Confirm
        open={dialog === "delete"}
        onOpenChange={(o) => !o && close()}
        title={`Delete ${e.name}?`}
        description={e.dir ? "Folders are deleted with everything in them. This can't be undone." : "This can't be undone."}
        action="Delete"
        onConfirm={() =>
          remove(e.path).then(
            () => {
              done();
              toast.success("Deleted");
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
  onRename: () => void;
  onMove: () => void;
  onCopy: () => void;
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
        <Button variant="ghost" size={props.size} aria-label={`Actions for ${e.name}`}>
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
        {!e.dir && (
          <>
            <DropdownMenuItem asChild>
              <a href={rawPath(e.path)} target="_blank" rel="noreferrer">
                <ExternalLink /> Raw
              </a>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuItem onSelect={dialog(props.onShare)}>
          <Link2 /> Share
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {!readOnly && (
          <DropdownMenuItem onSelect={dialog(props.onRename)}>
            <Pencil /> Rename
          </DropdownMenuItem>
        )}
        {!readOnly && (
          <DropdownMenuItem onSelect={dialog(props.onMove)}>
            <FolderInput /> Move
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={dialog(props.onCopy)}>
          <Copy /> Copy
        </DropdownMenuItem>
        {!readOnly && (
          <DropdownMenuItem variant="destructive" onSelect={dialog(props.onDelete)}>
            <Trash2 /> Delete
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
    const bad = badName(n) || (props.taken.includes(n) ? "Something with that name is already here." : "");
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
            <Label htmlFor="name">Name</Label>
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
              Cancel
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

/** Picks the folder to move or copy into; it can't be the top level or a read-only mount. */
export function DestinationDialog(props: {
  kind: "move" | "copy";
  entries: Item[];
  from: string;
  onClose: () => void;
  onPick: (dest: string) => void;
}) {
  const [at, setAt] = useState(props.from);
  const q = useListing(at);
  const me = useMe();
  const readOnly = !mountOf(at) || !!me.data?.mounts.find((m) => m.name === mountOf(at))?.readOnly;
  // A folder can't go inside itself.
  const inside = props.entries.some((e) => e.dir && at.startsWith(e.path));
  const same = props.kind === "move" && at === props.from;
  const what = props.entries.length === 1 ? props.entries[0].name : `${props.entries.length} items`;
  const verb = props.kind === "move" ? "Move" : "Copy";
  return (
    <Dialog open onOpenChange={(o) => !o && props.onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="break-all">
            {verb} {what}
          </DialogTitle>
          <DialogDescription>Choose the folder to {props.kind} into.</DialogDescription>
        </DialogHeader>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon-sm" aria-label="Up one folder" disabled={at === "/"} onClick={() => setAt(parentOf(at))}>
            <ArrowUp />
          </Button>
          <code className="min-w-0 truncate text-sm">{at === "/" ? "Files" : at}</code>
        </div>
        <div className="h-72 overflow-y-auto rounded-md border">
          {q.isPending ? (
            <p className="p-4 text-sm text-muted-foreground">Listing…</p>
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
                      className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-accent"
                      onClick={() => setAt(e.path)}
                    >
                      {at === "/" ? (
                        <MountIcon
                          type={me.data?.mounts.find((m) => m.name === e.name)?.type}
                          className="size-4 shrink-0 text-muted-foreground"
                        />
                      ) : (
                        <Folder className="size-4 shrink-0 text-muted-foreground" />
                      )}
                      <span className="truncate">{e.name}</span>
                    </button>
                  </li>
                ))}
              {q.data.every((e) => !e.dir) && <li className="p-4 text-muted-foreground">No folders here.</li>}
            </ul>
          )}
        </div>
        {readOnly && at !== "/" && <p className="text-sm text-muted-foreground">This mount is read-only.</p>}
        <DialogFooter>
          <Button variant="outline" onClick={props.onClose}>
            Cancel
          </Button>
          <Button disabled={readOnly || inside || same} onClick={() => props.onPick(at)}>
            {verb} here
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

import { useQuery } from "@tanstack/react-query";
import { Link2, Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { api, unwrap, type Share } from "@/api/client";
import { mountOf } from "@/api/dav";
import { Confirm } from "@/components/Confirm";
import { CopyField } from "@/components/CopyField";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAction, useShares } from "@/hooks/queries";
import { t } from "@/i18n";
import { formatDate } from "@/lib/format";

/** What a link shares: a Files page path ("/mount/…", folders end in /). */
export type Shareable = { path: string; name: string; dir: boolean };

/** Where a Files page path is: its mount and the path inside it. */
export function shareTarget(path: string) {
  const mount = mountOf(path);
  return { mount, path: path.slice(mount.length + 1).replace(/\/$/, "") || "/" };
}

/** Where a link points, as a Files page path ("/mount/…", folders end in /). */
export const sharedPath = (s: Share) => `/${s.mount}${s.path === "/" ? "" : s.path}${s.dir ? "/" : ""}`;

const toPaths = (list: Share[]) => new Set(list.map(sharedPath));
const none = new Set<string>();

/**
 * The Files page paths that have at least one share link. Every tree row
 * asks, so the set is built once per change to the links (a stable select).
 */
export function useSharedPaths() {
  return (
    useQuery({ queryKey: ["shares", "", ""], queryFn: () => unwrap(api.GET("/shares", { params: { query: {} } })), select: toPaths })
      .data ?? none
  );
}

/** Whether a link has passed its expiry. It's kept, so a later expiry opens it again. */
export const isExpired = (s: Share) => !!s.expires && new Date(s.expires) <= new Date();

/** A share link's addresses and what limits it. */
export function ShareLinks({ share: s }: { share: Share }) {
  return (
    <div className="grid min-w-0 gap-2">
      {s.viewUrl ? (
        <>
          <CopyField block value={s.viewUrl} label={t.shares.link} />
          <p className="text-xs text-muted-foreground">
            {t.shares.viewerNote} <CopyField value={s.url} label={t.shares.fileLink} />
          </p>
        </>
      ) : (
        <CopyField block value={s.url} label={t.shares.link} />
      )}
      <div className="flex flex-wrap gap-1">
        {s.hasPassword && <Badge variant="secondary">{t.password}</Badge>}
        {!s.expires ? (
          <Badge variant="outline">{t.shares.noExpiry}</Badge>
        ) : isExpired(s) ? (
          <Badge variant="destructive">{t.shares.expiredAt(formatDate(s.expires))}</Badge>
        ) : (
          <Badge variant="secondary">{t.shares.until(formatDate(s.expires))}</Badge>
        )}
        {s.dir && s.listing && <Badge variant="secondary">{t.shares.listsFiles}</Badge>}
      </div>
    </div>
  );
}

/** The share links to one file or folder, and a form for a new one. */
export function ShareDialog({ entry, onClose }: { entry: Shareable; onClose: () => void }) {
  const target = shareTarget(entry.path);
  const list = useShares(target);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Share | null>(null);
  const [deleting, setDeleting] = useState<Share | null>(null);
  const remove = useAction((id: string) => unwrap(api.DELETE("/shares/{id}", { params: { path: { id } } })), ["shares"], t.shares.deleted);
  const shares = list.data ?? [];
  const form = adding || editing || (list.data && shares.length === 0);

  return (
    <>
      <Dialog open onOpenChange={(o) => !o && onClose()}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{t.shares.title(entry.name)}</DialogTitle>
            <DialogDescription>{entry.dir ? t.shares.folderText : t.shares.fileText}</DialogDescription>
          </DialogHeader>
          {list.error && (
            <p role="alert" className="text-sm text-destructive">
              {list.error.message}
            </p>
          )}
          {form ? (
            <ShareForm
              key={editing?.id ?? "new"}
              entry={entry}
              share={editing}
              onDone={() => {
                setAdding(false);
                setEditing(null);
              }}
              onCancel={shares.length ? () => (setAdding(false), setEditing(null)) : onClose}
            />
          ) : (
            <>
              <ul className="grid max-h-[60vh] gap-4 overflow-y-auto">
                {shares.map((s) => (
                  <li key={s.id} className="grid gap-2 rounded-lg border p-3">
                    <ShareLinks share={s} />
                    <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                      <span>{s.lastAccess ? t.shares.openedAt(formatDate(s.lastAccess)) : t.shares.notOpened}</span>
                      <span>
                        <Button variant="ghost" size="sm" onClick={() => setEditing(s)}>
                          {t.edit}
                        </Button>
                        <Button variant="ghost" size="sm" className="text-destructive" onClick={() => setDeleting(s)}>
                          {t.delete}
                        </Button>
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
              <DialogFooter>
                <Button variant="outline" onClick={() => setAdding(true)}>
                  <Plus /> {t.shares.new}
                </Button>
                <Button onClick={onClose}>{t.done}</Button>
              </DialogFooter>
            </>
          )}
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

const pad = (n: number) => String(n).padStart(2, "0");

/** An ISO time as the value of a datetime-local input, in local time. */
function localInput(iso: string) {
  if (!iso) return "";
  const d = new Date(iso.replace(" ", "T"));
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Creates a link, or edits one: expiry, password and listing. */
export function ShareForm(props: { entry?: Shareable; share: Share | null; onDone: () => void; onCancel: () => void }) {
  const s = props.share;
  const dir = s ? s.dir : !!props.entry?.dir;
  const [usePassword, setUsePassword] = useState(!!s?.hasPassword);
  const [password, setPassword] = useState("");
  const [expires, setExpires] = useState(localInput(s?.expires ?? ""));
  const [listing, setListing] = useState(s?.listing ?? false);
  const [error, setError] = useState("");
  const create = useAction(
    (body: { mount: string; path: string; password?: string; expires?: string; listing?: boolean }) =>
      unwrap(api.POST("/shares", { body })),
    ["shares"],
    t.shares.made,
    true,
  );
  const update = useAction(
    ({ id, ...body }: { id: string; password?: string; expires?: string; listing?: boolean }) =>
      unwrap(api.PATCH("/shares/{id}", { params: { path: { id } }, body })),
    ["shares"],
    t.shares.saved,
    true,
  );
  const busy = create.isPending || update.isPending;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (usePassword && !password && !s?.hasPassword) return setError(t.shares.needPassword);
    // An expiry left as it was is kept, even one that has passed.
    const kept = !!s && expires === localInput(s.expires);
    const exp = expires ? new Date(expires).toISOString() : "";
    if (!kept && exp && new Date(exp) <= new Date()) return setError(t.shares.needFuture);
    // An empty password field keeps the current one.
    const pw = !usePassword ? "" : password || undefined;
    try {
      if (s) await update.mutateAsync({ id: s.id, expires: kept ? undefined : exp, password: pw, listing: dir ? listing : undefined });
      else
        await create.mutateAsync({
          ...shareTarget(props.entry!.path),
          expires: exp || undefined,
          password: pw || undefined,
          listing: dir ? listing : undefined,
        });
      props.onDone();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <form onSubmit={submit} className="grid gap-4">
      <div className="grid gap-2">
        <div className="flex items-center gap-2">
          <Checkbox id="use-password" checked={usePassword} onCheckedChange={(v) => setUsePassword(v === true)} />
          <Label htmlFor="use-password">{t.shares.askPassword}</Label>
        </div>
        {usePassword && (
          <Input
            type="password"
            aria-label={t.password}
            autoComplete="new-password"
            maxLength={72}
            placeholder={s?.hasPassword ? t.shares.keepPassword : t.password}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        )}
      </div>
      <div className="grid gap-2">
        <Label htmlFor="expires">{t.shares.stopsAt}</Label>
        <Input id="expires" type="datetime-local" value={expires} onChange={(e) => setExpires(e.target.value)} />
        {s && isExpired(s) && <p className="text-xs text-muted-foreground">{t.shares.revive}</p>}
      </div>
      {dir && (
        <div className="flex items-center gap-2">
          <Checkbox id="listing" checked={listing} onCheckedChange={(v) => setListing(v === true)} />
          <Label htmlFor="listing">{t.shares.list}</Label>
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={props.onCancel}>
          {t.cancel}
        </Button>
        <Button type="submit" disabled={busy}>
          <Link2 /> {s ? t.save : t.shares.make}
        </Button>
      </DialogFooter>
    </form>
  );
}

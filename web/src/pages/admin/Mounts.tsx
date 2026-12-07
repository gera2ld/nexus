import { FolderOpen, Pencil, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { api, unwrap, type AdminMount } from "@/api/client";
import { Confirm } from "@/components/Confirm";
import { Loading, PageHeader } from "@/components/Layout";
import { Pager, usePages } from "@/components/Pager";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { UserLabel, UserPicker } from "@/components/UserPicker";
import { typeNames, useAccounts, useMounts, useUsers } from "@/hooks/admin";
import { useAction } from "@/hooks/queries";
import { t } from "@/i18n";
import { matches } from "@/lib/format";
import { FolderBrowser } from "./FolderBrowser";

/**
 * The buttons' column, which stays in view while the table scrolls sideways.
 * It covers what scrolls under it, so its background is the row's made
 * opaque. Its line is a shadow: collapsed borders don't stay with the cell.
 */
const pinned =
  "sticky right-0 w-0 bg-background transition-colors in-[tr:hover]:bg-[color-mix(in_oklab,var(--muted)_50%,var(--background))] max-md:shadow-[inset_1px_0_var(--border)]";

export function Mounts() {
  const list = useMounts();
  const accounts = useAccounts();
  const [search, setSearch] = useState("");
  const [userId, setUserId] = useState("");
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<AdminMount | null>(null);
  const [deleting, setDeleting] = useState<AdminMount | null>(null);
  const remove = useAction(
    (id: string) => unwrap(api.DELETE("/admin/mounts/{id}", { params: { path: { id } } })),
    ["mounts", "storage-accounts"],
    t.admin.mountRemoved,
  );

  // Only users who have mounts are worth filtering by.
  const users = [...new Map(list.data?.map((m) => [m.user.id, m.user])).values()];
  // Removing a user's last mount drops the filter with it.
  const user = users.some((u) => u.id === userId) ? userId : "";
  const found = (list.data ?? []).filter(
    (m) => (!user || m.user.id === user) && matches(search, m.name, m.user.name, m.user.email, m.account.name, m.remotePath),
  );
  const pages = usePages(found);

  if (!list.data || !accounts.data) return <Loading error={list.error ?? accounts.error} />;
  const noAccounts = accounts.data.length === 0;
  return (
    <>
      <PageHeader title={t.mounts} description={t.admin.mountsText}>
        <Button onClick={() => setCreating(true)} disabled={noAccounts}>
          <Plus /> {t.admin.newMount}
        </Button>
      </PageHeader>
      {noAccounts ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          {t.admin.needAccount}{" "}
          <Link to="/admin" className="underline underline-offset-4">
            {t.admin.addAccount}
          </Link>
        </p>
      ) : list.data.length === 0 ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">{t.admin.noMounts}</p>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap gap-2">
            <Input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                pages.setPage(0);
              }}
              placeholder={t.admin.searchMounts}
              aria-label={t.admin.searchMounts}
              className="h-auto min-h-9 min-w-48 flex-1"
            />
            <UserPicker
              label={t.admin.user}
              users={users}
              value={user}
              all={t.admin.allUsers}
              onChange={(id) => {
                setUserId(id);
                pages.setPage(0);
              }}
              className="w-64 max-sm:w-full"
            />
          </div>
          {found.length === 0 ? (
            <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">{t.admin.noMatches}</p>
          ) : (
            <div className="overflow-hidden rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t.admin.user}</TableHead>
                    <TableHead>{t.admin.folder}</TableHead>
                    <TableHead>{t.storage}</TableHead>
                    <TableHead className={pinned} />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pages.shown.map((m) => (
                    <TableRow key={m.id}>
                      <TableCell className="max-w-56">
                        <UserLabel user={m.user} className="min-w-40" />
                      </TableCell>
                      <TableCell>
                        <span className="font-mono">{m.name}</span>
                        {m.readOnly && (
                          <Badge variant="outline" className="ml-2">
                            {t.readOnlyTag}
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="max-w-64 whitespace-normal">
                        <div className="min-w-40">{m.account.name}</div>
                        <div className="font-mono text-xs break-all text-muted-foreground">{m.remotePath || t.admin.allBuckets}</div>
                      </TableCell>
                      <TableCell className={pinned}>
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="icon" aria-label={t.editNamed(m.name)} title={t.edit} onClick={() => setEditing(m)}>
                            <Pencil />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="text-destructive hover:text-destructive"
                            aria-label={t.admin.removeOption(m.name)}
                            title={t.remove}
                            onClick={() => setDeleting(m)}
                          >
                            <Trash2 />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
          <Pager {...pages} />
        </>
      )}

      {creating && <MountForm onClose={() => setCreating(false)} />}
      {editing && <MountForm key={editing.id} mount={editing} onClose={() => setEditing(null)} />}
      <Confirm
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={t.admin.removeMount(deleting?.name ?? "", deleting?.user.email ?? "")}
        description={t.admin.removeMountText}
        action={t.remove}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
      />
    </>
  );
}

function MountForm({ mount, onClose }: { mount?: AdminMount; onClose: () => void }) {
  const users = useUsers();
  const accounts = useAccounts();
  const [userId, setUserId] = useState("");
  const [name, setName] = useState(mount?.name ?? "");
  const [accountId, setAccountId] = useState(mount?.account.id ?? accounts.data?.[0]?.id ?? "");
  const [remotePath, setRemotePath] = useState(mount?.remotePath ?? "");
  const [readOnly, setReadOnly] = useState(mount?.readOnly ?? false);
  const [picking, setPicking] = useState(false);
  const account = accounts.data?.find((a) => a.id === accountId);

  const save = useAction(
    () =>
      mount
        ? unwrap(
            api.PATCH("/admin/mounts/{id}", {
              params: { path: { id: mount.id } },
              body: { name: name.trim(), account: accountId, remotePath, readOnly },
            }),
          )
        : unwrap(api.POST("/admin/mounts", { body: { user: userId, name: name.trim(), account: accountId, remotePath, readOnly } })),
    ["mounts", "storage-accounts"],
    mount ? t.admin.mountSaved : t.admin.mountCreated,
  );

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    save.mutate(undefined, { onSuccess: onClose });
  }

  return (
    <>
      <Dialog open={!picking} onOpenChange={(o) => !o && onClose()}>
        <DialogContent>
          <form onSubmit={submit} className="grid gap-5">
            <DialogHeader>
              <DialogTitle>{mount ? t.editNamed(mount.name) : t.admin.newMount}</DialogTitle>
              <DialogDescription>{t.admin.newMountText}</DialogDescription>
            </DialogHeader>
            {mount ? (
              <UserLabel user={mount.user} className="text-sm" />
            ) : (
              <div className="grid gap-2">
                <Label htmlFor="m-user">{t.admin.user}</Label>
                <UserPicker id="m-user" label={t.admin.user} users={users.data} value={userId} onChange={setUserId} />
              </div>
            )}
            <div className="grid gap-2">
              <Label htmlFor="m-name">{t.admin.folderName}</Label>
              <Input
                id="m-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                maxLength={64}
                pattern="[a-z0-9][a-z0-9._\-]*"
                title={t.admin.folderNameRule}
                className="font-mono"
                placeholder="docs"
              />
              <p className="text-xs text-muted-foreground">{t.admin.folderNameHelp}</p>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="m-account">{t.admin.storageAccount}</Label>
              <NativeSelect id="m-account" value={accountId} onChange={(e) => setAccountId(e.target.value)} required>
                {accounts.data?.map((a) => (
                  <option key={a.id} value={a.id}>{`${a.name} (${typeNames[a.type]})`}</option>
                ))}
              </NativeSelect>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="m-path">{t.admin.remotePath}</Label>
              <div className="flex gap-2">
                <Input
                  id="m-path"
                  value={remotePath}
                  onChange={(e) => setRemotePath(e.target.value)}
                  required={account?.type === "local"}
                  className="font-mono"
                  placeholder={t.admin.remotePathPlaceholder[account?.type ?? "local"]}
                />
                <Button type="button" variant="outline" disabled={!account} onClick={() => setPicking(true)}>
                  <FolderOpen /> {t.browse}
                </Button>
              </div>
              {account && account.type !== "local" && (
                <p className="text-xs text-muted-foreground">{t.admin.remotePathHelp[account.type]}</p>
              )}
            </div>
            <Label className="font-normal">
              <Checkbox checked={readOnly} onCheckedChange={(c) => setReadOnly(!!c)} />
              {t.readOnly}
            </Label>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>
                {t.cancel}
              </Button>
              <Button type="submit" disabled={save.isPending || (!mount && !userId)}>
                {mount ? t.save : t.create}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      {picking && account && (
        <FolderBrowser
          account={account}
          initialPath={remotePath}
          onClose={() => setPicking(false)}
          onPick={(p) => {
            setRemotePath(p);
            setPicking(false);
          }}
        />
      )}
    </>
  );
}

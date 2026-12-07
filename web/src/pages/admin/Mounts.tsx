import { FolderOpen, Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { api, unwrap, type AdminMount } from "@/api/client";
import { Confirm } from "@/components/Confirm";
import { Loading, PageHeader } from "@/components/Layout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { typeNames, useAccounts, useMounts, useUsers } from "@/hooks/admin";
import { useAction } from "@/hooks/queries";
import { t } from "@/i18n";
import { FolderBrowser } from "./FolderBrowser";

export function Mounts() {
  const list = useMounts();
  const accounts = useAccounts();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<AdminMount | null>(null);
  const [deleting, setDeleting] = useState<AdminMount | null>(null);
  const remove = useAction(
    (id: string) => unwrap(api.DELETE("/admin/mounts/{id}", { params: { path: { id } } })),
    ["mounts", "storage-accounts"],
    t.admin.mountRemoved,
  );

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
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t.admin.user}</TableHead>
                <TableHead>{t.admin.folder}</TableHead>
                <TableHead>{t.storage}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.data.map((m, i) => (
                <TableRow key={m.id}>
                  <TableCell className={i > 0 && list.data[i - 1].user.id === m.user.id ? "text-muted-foreground/60" : undefined}>
                    {m.user.email}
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
                    <div>{m.account.name}</div>
                    <div className="font-mono text-xs break-all text-muted-foreground">{m.remotePath || t.admin.allBuckets}</div>
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <Button variant="ghost" size="sm" onClick={() => setEditing(m)}>
                      {t.edit}
                    </Button>
                    <Button variant="ghost" size="sm" className="text-destructive" onClick={() => setDeleting(m)}>
                      {t.remove}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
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
              <DialogDescription>{mount ? t.admin.mountFor(mount.user.email) : t.admin.newMountText}</DialogDescription>
            </DialogHeader>
            {!mount && (
              <div className="grid gap-2">
                <Label htmlFor="m-user">{t.admin.user}</Label>
                <NativeSelect id="m-user" required value={userId} onChange={(e) => setUserId(e.target.value)}>
                  <option value="" disabled>
                    {users.data ? t.admin.chooseUser : t.loading}
                  </option>
                  {users.data?.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name ? `${u.name} <${u.email}>` : u.email}
                    </option>
                  ))}
                </NativeSelect>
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
              <Button type="submit" disabled={save.isPending}>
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

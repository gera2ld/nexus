import { Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { api, unwrap, type Passkey } from "@/api/client";
import { addPasskey, passkeysSupported } from "@/api/passkeys";
import { Confirm } from "@/components/Confirm";
import { Loading, SectionHeader } from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAction, usePasskeys } from "@/hooks/queries";
import { t } from "@/i18n";
import { formatDate } from "@/lib/format";

/** The user's passkeys, a section of Settings. */
export function Passkeys() {
  const list = usePasskeys();
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState<Passkey | null>(null);
  const [removing, setRemoving] = useState<Passkey | null>(null);

  const add = useAction((v: Values) => addPasskey(v.name, v.password), ["passkeys"], undefined, true);
  const rename = useAction(
    ({ id, name }: { id: string; name: string }) => unwrap(api.PATCH("/passkeys/{id}", { params: { path: { id } }, body: { name } })),
    ["passkeys"],
    t.saved,
    true,
  );
  const remove = useAction(
    (id: string) => unwrap(api.DELETE("/passkeys/{id}", { params: { path: { id } } })),
    ["passkeys"],
    t.passkeys.removed,
  );

  if (!list.data) return <Loading error={list.error} />;
  return (
    <>
      <SectionHeader title={t.passkeys.title} description={passkeysSupported ? t.passkeys.description : t.passkeys.unsupported}>
        {passkeysSupported && (
          <Button
            onClick={() => {
              add.reset();
              setAdding(true);
            }}
          >
            <Plus /> {t.passkeys.add}
          </Button>
        )}
      </SectionHeader>

      {list.data.length === 0 ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">{t.passkeys.none}</p>
      ) : (
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t.name}</TableHead>
                <TableHead className="hidden md:table-cell">{t.passwords.created}</TableHead>
                <TableHead className="hidden md:table-cell">{t.passwords.lastUsed}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.data.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="font-medium whitespace-normal wrap-anywhere">{p.name}</TableCell>
                  <TableCell className="hidden md:table-cell">{formatDate(p.created)}</TableCell>
                  <TableCell className="hidden md:table-cell">{p.lastUsedAt ? formatDate(p.lastUsedAt) : t.never}</TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        rename.reset();
                        setRenaming(p);
                      }}
                    >
                      {t.edit}
                    </Button>
                    <Button variant="ghost" size="sm" className="text-destructive" onClick={() => setRemoving(p)}>
                      {t.remove}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {adding && (
        <PasskeyForm
          title={t.passkeys.add}
          description={t.passkeys.addText}
          submit={t.passkeys.next}
          askPassword
          busy={add.isPending}
          error={add.error?.message}
          onClose={() => setAdding(false)}
          // Cancelled in the browser's window: the form stays, to try again.
          onSubmit={(v) => add.mutate(v, { onSuccess: (p) => p && setAdding(false) })}
        />
      )}
      {renaming && (
        <PasskeyForm
          title={t.editNamed(renaming.name)}
          submit={t.save}
          name={renaming.name}
          busy={rename.isPending}
          error={rename.error?.message}
          onClose={() => setRenaming(null)}
          onSubmit={({ name }) => rename.mutate({ id: renaming.id, name }, { onSuccess: () => setRenaming(null) })}
        />
      )}
      <Confirm
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={t.passkeys.removeTitle(removing?.name ?? "")}
        description={t.passkeys.removeText}
        action={t.remove}
        onConfirm={() => removing && remove.mutate(removing.id)}
      />
    </>
  );
}

type Values = { name: string; password: string };

function PasskeyForm(props: {
  title: string;
  description?: string;
  submit: string;
  name?: string;
  askPassword?: boolean;
  busy: boolean;
  error?: string;
  onClose: () => void;
  onSubmit: (v: Values) => void;
}) {
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    props.onSubmit({ name: String(f.get("name")).trim(), password: String(f.get("password") ?? "") });
  }

  return (
    <Dialog open onOpenChange={(o) => !o && props.onClose()}>
      <DialogContent>
        <form onSubmit={submit} className="grid gap-5">
          <DialogHeader>
            <DialogTitle>{props.title}</DialogTitle>
            {props.description && <DialogDescription>{props.description}</DialogDescription>}
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="passkey-name">{t.name}</Label>
            <Input
              id="passkey-name"
              name="name"
              defaultValue={props.name}
              placeholder={t.passkeys.namePlaceholder}
              autoComplete="off"
              required
              maxLength={100}
              autoFocus
            />
          </div>
          {props.askPassword && (
            <div className="grid gap-2">
              <Label htmlFor="passkey-password">{t.passkeys.password}</Label>
              <Input id="passkey-password" name="password" type="password" autoComplete="current-password" required />
            </div>
          )}
          {props.error && (
            <p role="alert" className="text-sm text-destructive">
              {props.error}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={props.onClose}>
              {t.cancel}
            </Button>
            <Button type="submit" disabled={props.busy}>
              {props.submit}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

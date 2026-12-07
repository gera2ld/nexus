import { CalendarDays, Contact, Pencil, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { api, unwrap, type Collection } from "@/api/client";
import { ConfirmPopover } from "@/components/ConfirmPopover";
import { CopyField } from "@/components/CopyField";
import { Loading, PageHeader } from "@/components/Layout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAction, useCollections, type Kind } from "@/hooks/queries";
import { t } from "@/i18n";

type Component = "VEVENT" | "VTODO";
type Values = { name: string; description: string; color: string; components: Component[] };

const icons = { calendars: CalendarDays, addressbooks: Contact };

/** The one thing a calendar holds, if it holds only one. */
const only = (c: Collection) => (c.components?.length === 1 ? (c.components[0] as Component) : undefined);

// The typed client needs literal paths, so each call picks its own.
const calls = {
  create: (k: Kind, v: Values) =>
    k === "calendars"
      ? unwrap(
          api.POST("/calendars", {
            body: { name: v.name, description: v.description, color: v.color || undefined, components: v.components },
          }),
        )
      : unwrap(api.POST("/addressbooks", { body: { name: v.name, description: v.description } })),
  update: (k: Kind, slug: string, v: Values) => {
    const params = { path: { slug } };
    return k === "calendars"
      ? unwrap(api.PATCH("/calendars/{slug}", { params, body: { name: v.name, description: v.description, color: v.color } }))
      : unwrap(api.PATCH("/addressbooks/{slug}", { params, body: { name: v.name, description: v.description } }));
  },
  remove: (k: Kind, slug: string) => {
    const params = { path: { slug } };
    return k === "calendars" ? unwrap(api.DELETE("/calendars/{slug}", { params })) : unwrap(api.DELETE("/addressbooks/{slug}", { params }));
  },
};

export function Collections({ kind }: { kind: Kind }) {
  const tc = t.collections[kind];
  const list = useCollections(kind);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Collection | null>(null);

  const create = useAction((v: Values) => calls.create(kind, v), [kind], tc.created);
  const update = useAction(({ slug, v }: { slug: string; v: Values }) => calls.update(kind, slug, v), [kind], t.saved);
  const remove = useAction((slug: string) => calls.remove(kind, slug), [kind], tc.deleted);

  if (!list.data) return <Loading error={list.error} />;
  return (
    <>
      <PageHeader title={tc.title} icon={icons[kind]} description={tc.description}>
        <Button onClick={() => setCreating(true)}>
          <Plus /> {tc.new}
        </Button>
      </PageHeader>
      {list.data.length === 0 ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">{tc.none}</p>
      ) : (
        <div className="grid gap-3">
          {list.data.map((c) => (
            <Card key={c.slug} className="py-4">
              <CardContent className="grid gap-3">
                <div className="flex items-start gap-3">
                  {kind === "calendars" && (
                    <span
                      aria-hidden
                      className="mt-1.5 size-3 shrink-0 rounded-full border"
                      style={c.color ? { background: c.color.slice(0, 7), borderColor: "transparent" } : undefined}
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      <span className="font-medium break-words">{c.name || c.slug}</span>
                      <span className="text-sm text-muted-foreground">{tc.items(c.items, only(c))}</span>
                      {only(c) && (
                        <Badge variant="secondary">{only(c) === "VEVENT" ? t.collections.eventsOnly : t.collections.tasksOnly}</Badge>
                      )}
                    </div>
                    {c.description && <p className="mt-0.5 text-sm text-muted-foreground">{c.description}</p>}
                  </div>
                  <div className="-my-1 -mr-2 flex shrink-0">
                    <Button variant="ghost" size="icon-sm" aria-label={t.editNamed(c.name || c.slug)} onClick={() => setEditing(c)}>
                      <Pencil />
                    </Button>
                    <ConfirmPopover
                      title={t.deleteNamed(c.name || c.slug)}
                      description={c.items ? tc.deleteText(c.items, only(c)) : tc.deleteEmpty}
                      action={t.delete}
                      onConfirm={() => remove.mutate(c.slug)}
                    >
                      <Button variant="ghost" size="icon-sm" className="text-destructive" aria-label={t.deleteLabel(c.name || c.slug)}>
                        <Trash2 />
                      </Button>
                    </ConfirmPopover>
                  </div>
                </div>
                <CopyField value={c.url} label={t.connect.address} block />
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <CollectionForm
        key={creating ? "new" : "closed"}
        kind={kind}
        open={creating}
        onOpenChange={setCreating}
        title={tc.new}
        submit={t.create}
        busy={create.isPending}
        initial={{ name: "", description: "", color: kind === "calendars" ? "#3b82f6" : "", components: ["VEVENT", "VTODO"] }}
        onSubmit={(v) => create.mutate(v, { onSuccess: () => setCreating(false) })}
      />
      {editing && (
        <CollectionForm
          key={editing.slug}
          kind={kind}
          open
          onOpenChange={(o) => !o && setEditing(null)}
          title={t.editNamed(editing.name || editing.slug)}
          submit={t.save}
          busy={update.isPending}
          editing
          initial={{
            name: editing.name,
            description: editing.description,
            color: editing.color ?? "",
            components: (editing.components ?? []) as Component[],
          }}
          onSubmit={(v) => update.mutate({ slug: editing.slug, v }, { onSuccess: () => setEditing(null) })}
        />
      )}
    </>
  );
}

function CollectionForm(props: {
  kind: Kind;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  submit: string;
  busy: boolean;
  editing?: boolean;
  initial: Values;
  onSubmit: (v: Values) => void;
}) {
  const isCal = props.kind === "calendars";
  const [color, setColor] = useState(props.initial.color);
  const [components, setComponents] = useState<Component[]>(props.initial.components);

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    props.onSubmit({
      name: String(f.get("name")).trim(),
      description: String(f.get("description")).trim(),
      color,
      components,
    });
  }

  const toggle = (c: Component, on: boolean) => setComponents(on ? [...components, c] : components.filter((x) => x !== c));

  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent>
        <form onSubmit={submit} className="grid gap-5">
          <DialogHeader>
            <DialogTitle>{props.title}</DialogTitle>
            {!props.editing && <DialogDescription>{t.collections.addressText}</DialogDescription>}
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="c-name">{t.name}</Label>
            <Input id="c-name" name="name" defaultValue={props.initial.name} required maxLength={255} autoFocus />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="c-desc">{t.collections.description}</Label>
            <Textarea id="c-desc" name="description" defaultValue={props.initial.description} rows={2} maxLength={2000} />
          </div>
          {isCal && (
            <div className="grid gap-2">
              <Label htmlFor="c-color">{t.collections.colour}</Label>
              <div className="flex items-center gap-3">
                <input
                  id="c-color"
                  type="color"
                  value={color ? color.slice(0, 7) : "#3b82f6"}
                  disabled={!color}
                  onChange={(e) => setColor(e.target.value)}
                  className="h-9 w-14 cursor-pointer rounded-md border bg-transparent p-1 disabled:cursor-not-allowed disabled:opacity-40"
                />
                <Label className="font-normal">
                  <Checkbox checked={!color} onCheckedChange={(c) => setColor(c ? "" : "#3b82f6")} />
                  {t.collections.noColour}
                </Label>
              </div>
            </div>
          )}
          {isCal && !props.editing && (
            <fieldset className="grid gap-2">
              <legend className="mb-2 text-sm font-medium">{t.collections.holds}</legend>
              <Label className="font-normal">
                <Checkbox checked={components.includes("VEVENT")} onCheckedChange={(c) => toggle("VEVENT", !!c)} /> {t.collections.events}
              </Label>
              <Label className="font-normal">
                <Checkbox checked={components.includes("VTODO")} onCheckedChange={(c) => toggle("VTODO", !!c)} /> {t.collections.tasks}
              </Label>
            </fieldset>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => props.onOpenChange(false)}>
              {t.cancel}
            </Button>
            <Button type="submit" disabled={props.busy || (isCal && components.length === 0)}>
              {props.submit}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

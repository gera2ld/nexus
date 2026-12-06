import { File, Folder, Link2 } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { api, unwrap, type Share } from "@/api/client";
import { Confirm } from "@/components/Confirm";
import { Loading, PageHeader } from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAction, useShares } from "@/hooks/queries";
import { useAuth } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { ShareForm, ShareLinks } from "@/pages/files/ShareDialog";

/** Where a link points, as a Files page path. */
const where = (s: Share) => `/${s.mount}${s.path === "/" ? "" : s.path}${s.dir ? "/" : ""}`;

/** Every share link of the account. Links are made from the Files page. */
export function Shares() {
  const { account } = useAuth();
  const list = useShares();
  const [editing, setEditing] = useState<Share | null>(null);
  const [deleting, setDeleting] = useState<Share | null>(null);
  const remove = useAction((id: string) => unwrap(api.DELETE("/shares/{id}", { params: { path: { id } } })), ["shares"], "Link deleted");

  return (
    <>
      <PageHeader
        title="Share links"
        icon={Link2}
        description="Anyone with a link can open what it shares, without signing in. Make links with Share on the Files page."
      />
      {!list.data ? (
        <Loading error={list.error} />
      ) : list.data.length === 0 ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">No share links yet.</p>
      ) : (
        <ul className="grid gap-4">
          {list.data.map((s) => (
            <li key={s.id} className="grid gap-3 rounded-lg border p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Link to={`/files/${account?.id}${where(s)}`} className="flex min-w-0 items-center gap-2 font-medium hover:underline">
                  {s.dir ? <Folder className="size-4 shrink-0" /> : <File className="size-4 shrink-0" />}
                  <span className="truncate">{where(s)}</span>
                </Link>
                <span className="text-xs text-muted-foreground">
                  {s.lastAccess ? `Last opened ${formatDate(s.lastAccess)}` : "Not opened yet"}
                  <Button variant="ghost" size="sm" className="ml-2" onClick={() => setEditing(s)}>
                    Edit
                  </Button>
                  <Button variant="ghost" size="sm" className="text-destructive" onClick={() => setDeleting(s)}>
                    Delete
                  </Button>
                </span>
              </div>
              <ShareLinks share={s} />
            </li>
          ))}
        </ul>
      )}

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit link to {editing && where(editing)}</DialogTitle>
          </DialogHeader>
          {editing && <ShareForm share={editing} onDone={() => setEditing(null)} onCancel={() => setEditing(null)} />}
        </DialogContent>
      </Dialog>
      <Confirm
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete this link?"
        description="It stops working at once, for everyone who has it. A new link would be a different address."
        action="Delete"
        onConfirm={() => deleting && remove.mutate(deleting.id)}
      />
    </>
  );
}

// The ARIA combobox pattern: no native element lists pictures, and the search field handles the list's keys.
/* oxlint-disable jsx-a11y/prefer-tag-over-role, jsx-a11y/click-events-have-key-events */
import { Check, ChevronsUpDown } from "lucide-react";
import { useId, useState, type KeyboardEvent } from "react";
import { type AdminUser } from "@/api/client";
import { AccountAvatar } from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { t } from "@/i18n";
import { matches } from "@/lib/format";
import { cn } from "@/lib/utils";

/** How many users the picker lists at a time; searching finds the rest. */
const LIMIT = 10;

/** A user's picture and name, with the email below; just the email when there's no name. */
export function UserLabel({ user, className }: { user: AdminUser; className?: string }) {
  return (
    <span className={cn("flex min-w-0 items-center gap-2.5 text-left", className)}>
      <AccountAvatar account={user} className="size-8" />
      <span className="grid min-w-0 leading-tight">
        <span className="truncate font-medium">{user.name || user.email}</span>
        {user.name && <span className="truncate text-xs font-normal text-muted-foreground">{user.email}</span>}
      </span>
    </span>
  );
}

/** A button that opens a searchable list of users. With `all`, the list starts with that choice, for nobody in particular. */
export function UserPicker({
  id,
  label,
  users,
  value,
  all,
  onChange,
  className,
}: {
  id?: string;
  label: string;
  /** Undefined while loading. */
  users?: AdminUser[];
  /** The chosen user's id, or "". */
  value: string;
  all?: string;
  onChange: (id: string) => void;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const chosen = users?.find((u) => u.id === value);
  const pick = (user: string) => {
    onChange(user);
    setOpen(false);
  };
  return (
    // Modal, so the list scrolls inside a dialog, which blocks scrolling elsewhere.
    <Popover modal open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          aria-label={`${label}: ${chosen ? chosen.name || chosen.email : (all ?? t.admin.chooseUser)}`}
          disabled={!users}
          className={cn("h-auto min-h-9 min-w-0 justify-between px-3 py-1 font-normal", className)}
        >
          {chosen ? (
            <UserLabel user={chosen} />
          ) : (
            <span className={cn("truncate", !all && "text-muted-foreground")}>{users ? (all ?? t.admin.chooseUser) : t.loading}</span>
          )}
          <ChevronsUpDown className="text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-(--radix-popover-trigger-width) min-w-72 p-0">
        {/* Mounted only while open, so each opening starts with an empty search. */}
        <UserList users={users ?? []} value={value} all={all} onPick={pick} />
      </PopoverContent>
    </Popover>
  );
}

function UserList({ users, value, all, onPick }: { users: AdminUser[]; value: string; all?: string; onPick: (id: string) => void }) {
  const listId = useId();
  const [search, setSearch] = useState("");
  const [active, setActive] = useState(0);
  const found = users.filter((u) => matches(search, u.name, u.email));
  const options: (AdminUser | null)[] = [...(all && !search.trim() ? [null] : []), ...found.slice(0, LIMIT)];

  function onKeyDown(e: KeyboardEvent) {
    // While an input method is open, these keys are its own.
    if (e.nativeEvent.isComposing) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : options.length - 1;
      if (options.length) move((active + step) % options.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (active < options.length) onPick(options[active]?.id ?? "");
    }
  }

  function move(i: number) {
    setActive(i);
    document.getElementById(`${listId}-${i}`)?.scrollIntoView({ block: "nearest" });
  }

  return (
    <>
      <div className="border-b p-2">
        <Input
          role="combobox"
          aria-expanded
          aria-controls={listId}
          aria-activedescendant={options.length ? `${listId}-${active}` : undefined}
          aria-label={t.admin.searchUsers}
          placeholder={t.admin.searchUsers}
          autoComplete="off"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
        />
      </div>
      <div
        id={listId}
        role="listbox"
        aria-label={t.admin.user}
        className="max-h-[min(20rem,calc(var(--radix-popover-content-available-height)-6rem))] overflow-y-auto p-1"
      >
        {options.map((u, i) => (
          // The keyboard stays in the search field, which points here with aria-activedescendant.
          <div
            key={u?.id ?? ""}
            id={`${listId}-${i}`}
            role="option"
            tabIndex={-1}
            aria-selected={(u?.id ?? "") === value}
            className={cn("flex min-h-9 cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-sm", i === active && "bg-accent")}
            onMouseMove={() => setActive(i)}
            onClick={() => onPick(u?.id ?? "")}
          >
            {u ? <UserLabel user={u} /> : all}
            {(u?.id ?? "") === value && <Check className="ml-auto size-4 shrink-0" />}
          </div>
        ))}
      </div>
      {found.length === 0 && <p className="px-3 pb-3 text-center text-sm text-muted-foreground">{t.admin.noUsers}</p>}
      {found.length > LIMIT && <p className="border-t px-3 py-2 text-xs text-muted-foreground">{t.admin.moreUsers(LIMIT, found.length)}</p>}
    </>
  );
}

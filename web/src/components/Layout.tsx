import { ChevronRight, ExternalLink, LogOut, Settings, type LucideIcon } from "lucide-react";
import { createContext, useContext, useState } from "react";
import { createPortal } from "react-dom";
import { Link, NavLink, Outlet, useLocation } from "react-router";
import { type Account } from "@/api/client";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAvatarURL } from "@/hooks/queries";
import { t } from "@/i18n";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";

/** A page in the account menu, with its count (if any) beside it. */
export type NavItem = { to: string; label: string; icon: LucideIcon; end?: boolean; count?: number };

/** Where the page shows where it is: the header, beside the title. */
const CrumbSlot = createContext<HTMLElement | null>(null);

/**
 * Shows the current page's place in the header: a page title, or the Files
 * page's folder path. One page shows it at a time.
 */
export function HeaderCrumbs({ children }: { children: React.ReactNode }) {
  const slot = useContext(CrumbSlot);
  return slot ? createPortal(children, slot) : null;
}

/** The dashboard: admin holds the pages only admins get. */
export function Layout({ nav, admin }: { nav: NavItem[]; admin?: NavItem[] }) {
  const { signOut, account } = useAuth();
  const { pathname } = useLocation();
  // The Files page fills the window: its tree and content scroll on their own.
  const fill = pathname.startsWith("/files");
  const width = fill ? "" : "max-w-5xl";
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  return (
    <div className={fill ? "flex h-svh flex-col" : "min-h-svh"}>
      <header className="sticky top-0 z-20 shrink-0 border-b bg-background">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 max-md:gap-x-4">
          <Link to="/files" className="flex shrink-0 items-center gap-2 font-semibold">
            <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="size-6" />
            {/* Phones leave the room to the breadcrumbs. */}
            <span className="max-md:sr-only">Nexus</span>
          </Link>
          <div className="-ml-3 flex min-w-0 flex-1 items-center gap-2">
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
            {/* Only for admins: anyone else gets "Not found" there. */}
            {admin && /^\/admin(\/|$)/.test(pathname) && <Badge>{t.nav.admin}</Badge>}
            <div ref={setSlot} className="flex min-w-0 flex-1 items-center gap-1 text-sm" />
          </div>
          {account && <AccountMenu account={account} items={nav} admin={admin} onSignOut={signOut} />}
        </div>
      </header>
      <main className={cn("mx-auto w-full px-4", fill ? "flex min-h-0 flex-1 flex-col py-4" : "py-6", width)}>
        <CrumbSlot.Provider value={slot}>
          <Outlet />
        </CrumbSlot.Provider>
      </main>
    </div>
  );
}

/** The account's Libravatar picture, or its initials while there's none. */
export function AccountAvatar({ account, className }: { account: Pick<Account, "email" | "name">; className?: string }) {
  const src = useAvatarURL(account.email);
  return (
    <Avatar className={className}>
      <AvatarImage src={src} alt="" referrerPolicy="no-referrer" />
      <AvatarFallback className="text-xs font-medium">{initials(account)}</AvatarFallback>
    </Avatar>
  );
}

/** Up to two initials from the name, else the email's first letter. */
function initials(a: Pick<Account, "email" | "name">) {
  const words = (a.name ?? "").trim().split(/\s+/).filter(Boolean);
  return (words.length ? words.slice(0, 2).map((w) => w[0]) : [a.email[0]]).join("").toUpperCase();
}

function AccountMenu({
  account,
  items,
  admin,
  onSignOut,
}: {
  account: Account;
  items: NavItem[];
  admin?: NavItem[];
  onSignOut: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        aria-label={t.nav.account(account.email)}
      >
        <AccountAvatar account={account} className="size-8" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-56">
        <DropdownMenuLabel className="font-normal">
          {account.name && <div className="text-sm font-medium break-words">{account.name}</div>}
          <div className="text-sm break-all text-muted-foreground">{account.email}</div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <MenuLinks items={items} />
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        {admin && (
          <>
            <DropdownMenuGroup>
              <DropdownMenuLabel className="text-xs text-muted-foreground">{t.nav.admin}</DropdownMenuLabel>
              <MenuLinks items={admin} />
              {/* These stay in PocketBase's own admin UI, which has its own sign-in. */}
              <DropdownMenuItem asChild>
                <a href="/_/" target="_blank" rel="noreferrer">
                  <ExternalLink /> {t.nav.pocketbase}
                </a>
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuItem asChild>
          <Link to="/account/settings">
            <Settings /> {t.settings}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onSignOut}>
          <LogOut /> {t.nav.signOut}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function MenuLinks({ items }: { items: NavItem[] }) {
  return items.map(({ to, label, icon: Icon, end, count }) => (
    <DropdownMenuItem key={to} asChild>
      <NavLink to={to} end={end} className={({ isActive }) => cn(isActive && "bg-accent/60 font-medium")}>
        <Icon /> {label}
        {!!count && <span className="ml-auto text-xs text-muted-foreground tabular-nums">{count}</span>}
      </NavLink>
    </DropdownMenuItem>
  ));
}

/** A titled section of a page, with optional actions on the right. */
export function SectionHeader({ title, description, children }: { title: string; description?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h2 className="text-lg font-semibold">{title}</h2>
        {description && <p className="mt-1 max-w-prose text-sm text-muted-foreground">{description}</p>}
      </div>
      {children}
    </div>
  );
}

export function PageHeader({
  title,
  icon: Icon,
  description,
  children,
}: {
  title: string;
  icon?: LucideIcon;
  description?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <HeaderCrumbs>
        <span className="truncate font-medium">{title}</span>
      </HeaderCrumbs>
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          {Icon && <Icon className="size-6 shrink-0 text-muted-foreground" />}
          {title}
        </h1>
        {description && <p className="mt-1 max-w-prose text-sm text-muted-foreground">{description}</p>}
      </div>
      {children}
    </div>
  );
}

export function NotFound({ home }: { home: string }) {
  return (
    <div className="py-16 text-center">
      <h1 className="text-2xl font-semibold tracking-tight">{t.notFound.title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{t.notFound.text}</p>
      <Link to={home} className="mt-4 inline-block text-sm underline underline-offset-4">
        {t.notFound.home}
      </Link>
    </div>
  );
}

export function Loading({ error }: { error?: Error | null }) {
  return <p className="text-sm text-muted-foreground">{error ? error.message : t.loading}</p>;
}

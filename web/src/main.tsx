import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { CalendarDays, Contact, ExternalLink, HardDrive, Link2, Plug, Users } from "lucide-react";
import { createBrowserRouter, Navigate, RouterProvider, useLocation } from "react-router";
import { ApiError, realm } from "@/api/client";
import { Layout, Loading, NotFound, type NavItem } from "@/components/Layout";
import { Toaster } from "@/components/ui/sonner";
import { useMe, useShares } from "@/hooks/queries";
import { t } from "@/i18n";
import { AuthProvider, useAuth } from "@/lib/auth";
import { Mounts } from "@/pages/admin/Mounts";
import { Storage } from "@/pages/admin/Storage";
import { Settings } from "@/pages/Settings";
import { Files } from "@/pages/files/Files";
import { Collections } from "@/pages/Collections";
import { Connect } from "@/pages/Connect";
import { Landing } from "@/pages/Landing";
import { Shares } from "@/pages/Shares";
import { SignIn } from "@/pages/SignIn";
import "./index.css";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // A 4xx won't get better by asking again.
      retry: (n, e) => !(e instanceof ApiError && e.status < 500) && n < 2,
      refetchOnWindowFocus: false,
    },
  },
});

/** service: shown only while /me says it's on for this user. */
const accountNav: (NavItem & { service?: "calendars" | "contacts" })[] = [
  // Files is the only page with a header link (the logo); the rest sit in the account menu.
  { to: "/account/connect", label: t.connectApps, icon: Plug, menu: true },
  { to: "/account/calendars", label: t.calendars, icon: CalendarDays, menu: true, service: "calendars" },
  { to: "/account/contacts", label: t.contacts, icon: Contact, menu: true, service: "contacts" },
  { to: "/account/shares", label: t.shareLinks, icon: Link2, menu: true },
];

const adminNav: NavItem[] = [
  { to: "/admin", label: t.storage, icon: HardDrive, end: true },
  { to: "/admin/mounts", label: t.mounts, icon: Users },
];

// Users, logs and backups stay in PocketBase's own admin UI.
const pocketbaseLink = (
  <a href="/_/" className="flex items-center gap-1 hover:text-foreground" title={t.nav.pocketbase}>
    PocketBase <ExternalLink className="size-3.5" />
  </a>
);

const checking = (
  <div className="p-6">
    <Loading />
  </div>
);

/** The user sign-in page; goes on to the page that asked for it, else Files. */
function Login() {
  const { signedIn } = useAuth();
  // In history state, not the URL, so a link can't choose where sign-in leads.
  const from = (useLocation().state as { from?: string } | null)?.from;
  if (signedIn === null) return checking;
  return signedIn ? <Navigate to={from ?? "/files"} replace /> : <SignIn />;
}

/** The user pages, which send signed-out visitors to /login. */
function Account() {
  const { signedIn } = useAuth();
  const { pathname, search, hash } = useLocation();
  if (signedIn === null) return checking;
  return signedIn ? <AccountLayout /> : <Navigate to="/login" state={{ from: pathname + search + hash }} replace />;
}

/** The admin pages, which show their sign-in in place. */
function Admin() {
  const { signedIn } = useAuth();
  if (signedIn === null) return checking;
  return signedIn ? <Layout title={t.nav.admin} home="/admin" nav={adminNav} extra={pocketbaseLink} /> : <SignIn />;
}

function AccountLayout() {
  const me = useMe();
  const shares = useShares().data?.length;
  const nav = accountNav
    .filter((n) => !n.service || me.data?.[n.service])
    .map((n) => (n.to === "/account/shares" ? { ...n, count: shares } : n));
  return <Layout title="Nexus" home="/files" nav={nav} settings="/account/settings" />;
}

// The user pages (/, /login, /account and /files) and /admin are separate sign-ins (users and superusers), so each
// page load gets only its own routes; moving between them is a page load.
const router = createBrowserRouter(
  realm === "users"
    ? [
        { path: "/", element: <Landing /> },
        { path: "/login", element: <Login /> },
        {
          // Files is the dashboard's home page; the rest live under /account.
          element: <Account />,
          children: [
            { path: "account/connect", element: <Connect /> },
            { path: "account/settings", element: <Settings /> },
            { path: "account/calendars", element: <Collections key="calendars" kind="calendars" /> },
            { path: "account/contacts", element: <Collections key="addressbooks" kind="addressbooks" /> },
            { path: "account/shares", element: <Shares /> },
            // /files shows the mounts too, so there's nothing to redirect.
            { path: "files", element: <Files /> },
            { path: "files/:uid/*", element: <Files /> },
            { path: "*", element: <NotFound home="/files" /> },
          ],
        },
      ]
    : [
        {
          path: "/admin",
          element: <Admin />,
          children: [
            // Storage is the admin home page, as Files is the user's.
            { index: true, element: <Storage /> },
            { path: "mounts", element: <Mounts /> },
            { path: "*", element: <NotFound home="/admin" /> },
          ],
        },
      ],
);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
      <Toaster position="bottom-right" containerAriaLabel={t.notifications} />
    </QueryClientProvider>
  </StrictMode>,
);

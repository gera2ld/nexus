import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { CalendarDays, Contact, HardDrive, Link2, Plug, Users } from "lucide-react";
import { createBrowserRouter, Navigate, Outlet, RouterProvider, useLocation } from "react-router";
import { ApiError } from "@/api/client";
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
  // Files is the only page with a header link (the logo).
  { to: "/account/connect", label: t.connectApps, icon: Plug },
  { to: "/account/calendars", label: t.calendars, icon: CalendarDays, service: "calendars" },
  { to: "/account/contacts", label: t.contacts, icon: Contact, service: "contacts" },
  { to: "/account/shares", label: t.shareLinks, icon: Link2 },
];

const adminNav: NavItem[] = [
  { to: "/admin", label: t.storage, icon: HardDrive, end: true },
  { to: "/admin/mounts", label: t.mounts, icon: Users },
];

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

/** The dashboard, which sends signed-out visitors to /login. */
function Account() {
  const { signedIn } = useAuth();
  const { pathname, search, hash } = useLocation();
  if (signedIn === null) return checking;
  return signedIn ? <AccountLayout /> : <Navigate to="/login" state={{ from: pathname + search + hash }} replace />;
}

/** The admin pages; anyone else gets "Not found". The server checks again. */
function AdminOnly() {
  return useAuth().account?.is_admin ? <Outlet /> : <NotFound home="/files" />;
}

function AccountLayout() {
  const { account } = useAuth();
  const me = useMe();
  const shares = useShares().data?.length;
  const nav = accountNav
    .filter((n) => !n.service || me.data?.[n.service])
    .map((n) => (n.to === "/account/shares" ? { ...n, count: shares } : n));
  return <Layout nav={nav} admin={account?.is_admin ? adminNav : undefined} />;
}

const router = createBrowserRouter([
  { path: "/", element: <Landing /> },
  { path: "/login", element: <Login /> },
  {
    // Files is the dashboard's home page; the rest live under /account and /admin.
    element: <Account />,
    children: [
      { path: "account/connect", element: <Connect /> },
      { path: "account/settings", element: <Settings /> },
      { path: "account/calendars", element: <Collections key="calendars" kind="calendars" /> },
      { path: "account/contacts", element: <Collections key="addressbooks" kind="addressbooks" /> },
      { path: "account/shares", element: <Shares /> },
      {
        path: "admin",
        element: <AdminOnly />,
        children: [
          { index: true, element: <Storage /> },
          { path: "mounts", element: <Mounts /> },
          { path: "*", element: <NotFound home="/files" /> },
        ],
      },
      // /files shows the mounts too, so there's nothing to redirect.
      { path: "files", element: <Files /> },
      { path: "files/:uid/*", element: <Files /> },
      { path: "*", element: <NotFound home="/files" /> },
    ],
  },
]);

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

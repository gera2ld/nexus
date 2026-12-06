import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { CalendarDays, Contact, ExternalLink, HardDrive, Link2, Plug, Users } from "lucide-react";
import { createBrowserRouter, Navigate, RouterProvider } from "react-router";
import { ApiError, realm } from "@/api/client";
import { Layout, Loading, NotFound, type NavItem } from "@/components/Layout";
import { Toaster } from "@/components/ui/sonner";
import { useMe, useShares } from "@/hooks/queries";
import { AuthProvider, useAuth } from "@/lib/auth";
import { Mounts } from "@/pages/admin/Mounts";
import { Storage } from "@/pages/admin/Storage";
import { Settings } from "@/pages/Settings";
import { Files } from "@/pages/files/Files";
import { Collections } from "@/pages/Collections";
import { Connect } from "@/pages/Connect";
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
  { to: "/account/connect", label: "Connect apps", icon: Plug, menu: true },
  { to: "/account/calendars", label: "Calendars", icon: CalendarDays, menu: true, service: "calendars" },
  { to: "/account/contacts", label: "Contacts", icon: Contact, menu: true, service: "contacts" },
  { to: "/account/shares", label: "Share links", icon: Link2, menu: true },
];

const adminNav: NavItem[] = [
  { to: "/admin", label: "Storage", icon: HardDrive, end: true },
  { to: "/admin/mounts", label: "Mounts", icon: Users },
];

// Users, logs and backups stay in PocketBase's own admin UI.
const pocketbaseLink = (
  <a href="/_/" className="flex items-center gap-1 hover:text-foreground" title="Users, logs and backups">
    PocketBase <ExternalLink className="size-3.5" />
  </a>
);

function AccountLayout() {
  const me = useMe();
  const shares = useShares().data?.length;
  const nav = accountNav
    .filter((n) => !n.service || me.data?.[n.service])
    .map((n) => (n.to === "/account/shares" ? { ...n, count: shares } : n));
  return <Layout title="Nexus" home="/files" nav={nav} settings="/account/settings" />;
}

// The user pages (/, /account and /files) and /admin are separate sign-ins (users and superusers), so each
// page load gets only its own routes; moving between them is a page load.
const router = createBrowserRouter(
  realm === "users"
    ? [
        {
          // Files is the home page; the rest live under /account.
          path: "/",
          element: <AccountLayout />,
          children: [
            { index: true, element: <Navigate to="/files" replace /> },
            { path: "account/connect", element: <Connect /> },
            { path: "account/settings", element: <Settings /> },
            { path: "account/calendars", element: <Collections key="calendars" kind="calendars" /> },
            { path: "account/contacts", element: <Collections key="addressbooks" kind="addressbooks" /> },
            { path: "account/shares", element: <Shares /> },
            // /files shows the mounts too, so there's nothing to redirect.
            { path: "files", element: <Files /> },
            { path: "files/:uid/*", element: <Files /> },
            { path: "*", element: <NotFound home="/" /> },
          ],
        },
      ]
    : [
        {
          path: "/admin",
          element: <Layout title="Nexus admin" home="/admin" nav={adminNav} extra={pocketbaseLink} />,
          children: [
            // Storage is the admin home page, as Files is the user's.
            { index: true, element: <Storage /> },
            { path: "mounts", element: <Mounts /> },
            { path: "*", element: <NotFound home="/admin" /> },
          ],
        },
      ],
);

function App() {
  const { signedIn } = useAuth();
  if (signedIn === null)
    return (
      <div className="p-6">
        <Loading />
      </div>
    );
  if (!signedIn) return <SignIn />;
  return <RouterProvider router={router} />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <App />
      </AuthProvider>
      <Toaster position="bottom-right" />
    </QueryClientProvider>
  </StrictMode>,
);

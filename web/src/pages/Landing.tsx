import { CalendarDays, Contact, Folder, HardDrive, KeyRound, Link2, type LucideIcon } from "lucide-react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";

type Feature = { icon: LucideIcon; title: string; text: string };

const features: Feature[] = [
  {
    icon: CalendarDays,
    title: "Calendars and tasks",
    text: "Events and to-dos sync over CalDAV with Thunderbird and other calendar apps.",
  },
  {
    icon: Contact,
    title: "Contacts",
    text: "One address book on every device, over CardDAV.",
  },
  {
    icon: Folder,
    title: "Files",
    text: "Browse, preview and edit in the browser, or connect Finder, rclone and other WebDAV apps.",
  },
  {
    icon: Link2,
    title: "Share links",
    text: "Send a file or publish a folder as a website, with an optional password and expiry date.",
  },
  {
    icon: KeyRound,
    title: "App Passwords",
    text: "Each device gets its own password, limited to what it needs. Revoke one without touching the rest.",
  },
  {
    icon: HardDrive,
    title: "Your storage",
    text: "Keep files on local disk, S3 or another WebDAV server. The admin chooses which folders each person sees.",
  },
];

/** The public page at /. It looks the same signed in or out. */
export function Landing() {
  return (
    <div className="min-h-svh">
      <header className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
        <Link to="/" className="flex items-center gap-2 font-semibold">
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="size-6" />
          Nexus
        </Link>
        <nav className="flex items-center gap-1">
          <Button asChild variant="ghost" size="sm">
            <Link to="/files">Dashboard</Link>
          </Button>
          <Button asChild variant="ghost" size="sm">
            {/* A page load: /admin is a separate sign-in. */}
            <a href="/admin">Admin</a>
          </Button>
        </nav>
      </header>
      <main className="mx-auto max-w-5xl px-4 pb-20">
        <section className="grid items-center gap-12 py-14 md:grid-cols-[3fr_2fr] md:py-24">
          <div>
            <h1 className="text-4xl font-semibold tracking-tight text-balance md:text-5xl">
              Your calendars, contacts and files, on your own server
            </h1>
            <p className="mt-5 max-w-prose text-lg text-pretty text-muted-foreground">
              Nexus keeps them in one place and syncs them with the apps you already use.
            </p>
            <Button asChild size="lg" className="mt-8">
              <Link to="/files">Open dashboard</Link>
            </Button>
          </div>
          <LinkedNodes />
        </section>
        <section aria-labelledby="features">
          <h2 id="features" className="text-2xl font-semibold tracking-tight">
            What it does
          </h2>
          <ul className="mt-6 grid gap-x-10 sm:grid-cols-2 lg:grid-cols-3">
            {features.map(({ icon: Icon, title, text }) => (
              <li key={title} className="border-t py-6">
                <h3 className="flex items-center gap-2 font-medium">
                  <Icon className="size-5 shrink-0 text-muted-foreground" />
                  {title}
                </h3>
                <p className="mt-2 text-sm text-pretty text-muted-foreground">{text}</p>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  );
}

/** The logo's N, with what Nexus links as its four nodes. */
function LinkedNodes() {
  const nodes: [LucideIcon, number, number][] = [
    [CalendarDays, 40, 40],
    [Contact, 40, 200],
    [Folder, 200, 200],
    [Link2, 200, 40],
  ];
  return (
    <svg viewBox="0 0 240 240" aria-hidden className="mx-auto w-full max-w-72 max-md:hidden">
      <path
        d="M40 200V40L200 200V40"
        fill="none"
        strokeWidth="10"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="stroke-primary"
      />
      {nodes.map(([Icon, x, y]) => (
        <g key={`${x},${y}`} className="text-primary-foreground">
          <circle cx={x} cy={y} r="36" className="fill-primary" />
          <Icon x={x - 16} y={y - 16} width={32} height={32} />
        </g>
      ))}
    </svg>
  );
}

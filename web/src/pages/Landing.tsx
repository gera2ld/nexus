import { CalendarDays, Contact, Folder, HardDrive, KeyRound, Link2, type LucideIcon } from "lucide-react";
import { Link } from "react-router";
import { LanguageMenu } from "@/components/LanguageMenu";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";

type Feature = { icon: LucideIcon; title: string; text: string };

const features: Feature[] = [
  {
    icon: CalendarDays,
    title: t.landing.calendars,
    text: t.landing.calendarsText,
  },
  {
    icon: Contact,
    title: t.contacts,
    text: t.landing.contactsText,
  },
  {
    icon: Folder,
    title: t.files,
    text: t.landing.filesText,
  },
  {
    icon: Link2,
    title: t.shareLinks,
    text: t.landing.sharesText,
  },
  {
    icon: KeyRound,
    title: t.appPasswords,
    text: t.landing.passwordsText,
  },
  {
    icon: HardDrive,
    title: t.landing.storage,
    text: t.landing.storageText,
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
          <LanguageMenu compact />
          <Button asChild variant="ghost" size="sm">
            <Link to="/files">{t.landing.dashboard}</Link>
          </Button>
          <Button asChild variant="ghost" size="sm">
            {/* A page load: /admin is a separate sign-in. */}
            <a href="/admin">{t.landing.admin}</a>
          </Button>
        </nav>
      </header>
      <main className="mx-auto max-w-5xl px-4 pb-20">
        <section className="grid items-center gap-12 py-14 md:grid-cols-[3fr_2fr] md:py-24">
          <div>
            {/* Chinese and Japanese would otherwise break lines inside a word. */}
            <h1 className="text-4xl font-semibold tracking-tight text-balance wrap-anywhere md:text-5xl [&:lang(ja)]:[word-break:auto-phrase] [&:lang(zh)]:break-keep">
              {t.landing.title}
            </h1>
            <p className="mt-5 max-w-prose text-lg text-pretty text-muted-foreground">{t.landing.text}</p>
            <Button asChild size="lg" className="mt-8">
              <Link to="/files">{t.landing.open}</Link>
            </Button>
          </div>
          <LinkedNodes />
        </section>
        <section aria-labelledby="features">
          <h2 id="features" className="text-2xl font-semibold tracking-tight">
            {t.landing.what}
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

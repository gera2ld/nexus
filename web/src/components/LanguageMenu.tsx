import { ChevronDown, Languages } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { t } from "@/i18n";
import { choose, chosen, lang, languages, type Lang } from "@/i18n/lang";
import { cn } from "@/lib/utils";

/** The languages as menu items; each is in its own language, so anyone can find theirs. */
function LanguageItems() {
  return (
    <DropdownMenuRadioGroup value={chosen} onValueChange={(l) => choose(l as Lang | "")}>
      <DropdownMenuRadioItem value="">{t.browserLanguage}</DropdownMenuRadioItem>
      {Object.entries(languages).map(([l, { name, tag }]) => (
        <DropdownMenuRadioItem key={l} value={l} lang={tag}>
          {name}
        </DropdownMenuRadioItem>
      ))}
    </DropdownMenuRadioGroup>
  );
}

/**
 * One row of another menu, showing the language, which opens the list below
 * it. Not a submenu: on phones there's no room for one beside the menu.
 */
export function LanguageSection() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <DropdownMenuItem
        aria-expanded={open}
        onSelect={(e) => {
          e.preventDefault(); // keeps the menu open
          setOpen(!open);
        }}
      >
        <Languages /> {t.language}
        <span className="ml-auto text-xs text-muted-foreground">{languages[lang].name}</span>
        <ChevronDown className={cn("transition-transform", open && "rotate-180")} />
      </DropdownMenuItem>
      {open && <LanguageItems />}
    </>
  );
}

/** A button showing the language, which opens the list. compact: only its icon on phones. */
export function LanguageMenu({ variant = "ghost", compact = false }: { variant?: "ghost" | "outline"; compact?: boolean }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant={variant} size="sm" title={t.language}>
          <Languages />
          <span className="sr-only">{t.language}</span>
          <span className={cn(compact && "max-sm:sr-only")}>{languages[lang].name}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <LanguageItems />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

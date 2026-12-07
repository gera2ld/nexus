import { Languages } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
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

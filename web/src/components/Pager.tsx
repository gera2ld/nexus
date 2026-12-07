import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";

const SIZE = 20;

/** One page of a list that's already loaded; pass the rest to Pager. */
export function usePages<T>(all: T[]) {
  const [page, setPage] = useState(0);
  // A list that got shorter moves back to its last page.
  const last = Math.max(0, Math.ceil(all.length / SIZE) - 1);
  const at = Math.min(page, last);
  return { shown: all.slice(at * SIZE, (at + 1) * SIZE), at, last, total: all.length, setPage };
}

/** Which page it is, and buttons to the next ones; nothing for a single page. */
export function Pager({ at, last, total, shown, setPage }: ReturnType<typeof usePages>) {
  if (last === 0) return null;
  return (
    <nav aria-label={t.pager.pages} className="mt-3 flex items-center justify-end gap-2 text-sm text-muted-foreground">
      <span>{t.pager.range(at * SIZE + 1, at * SIZE + shown.length, total)}</span>
      <Button variant="outline" size="icon" aria-label={t.pager.previous} disabled={at === 0} onClick={() => setPage(at - 1)}>
        <ChevronLeft />
      </Button>
      <Button variant="outline" size="icon" aria-label={t.pager.next} disabled={at === last} onClick={() => setPage(at + 1)}>
        <ChevronRight />
      </Button>
    </nav>
  );
}

import { viewerText } from "@/i18n/viewer";

/**
 * "Loading…" in the middle of a file viewer, in a flex column or a sized box.
 * Its own module, not Layout's: that one would pull the dashboard into the
 * share viewer.
 */
export function ViewerLoading({ text = viewerText.loading }: { text?: string }) {
  return <p className="grid h-full flex-1 place-items-center p-4 text-center text-sm text-muted-foreground">{text}</p>;
}

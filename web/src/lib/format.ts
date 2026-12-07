import { locale } from "@/i18n/lang";

/** PocketBase dates ("2026-11-23 10:00:00.000Z") as a short local date. */
export function formatDate(s: string): string {
  if (!s) return "";
  const d = new Date(s.replace(" ", "T"));
  return Number.isNaN(d.getTime()) ? s : d.toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" });
}

/** A byte count for people: 512 B, 1.5 KB, 23 MB. */
export function formatSize(n: number) {
  if (n < 1024) return `${n} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let v = n;
  let u = -1;
  do {
    v /= 1024;
    u++;
  } while (v >= 1024 && u < units.length - 1);
  return `${v.toFixed(v < 10 ? 1 : 0)} ${units[u]}`;
}

/** A file's modification time, or a dash when the backend has none. */
export function formatTime(d?: Date) {
  return d && !Number.isNaN(d.getTime()) ? d.toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" }) : "—";
}

/** Whether every word of the search is somewhere in the texts, in any case and order. */
export function matches(search: string, ...texts: string[]): boolean {
  const all = texts.join("\n").toLocaleLowerCase();
  return search
    .toLocaleLowerCase()
    .split(/\s+/)
    .every((word) => all.includes(word));
}

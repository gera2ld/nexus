// Which language the app is in (docs/WEB.md). Both bundles use it, so it
// stays small; the texts are in the files beside it.

/** The languages, by the first part of a browser's tag: each one's own name, and its full tag for <html lang>. */
export const languages = {
  en: { name: "English", tag: "en" },
  zh: { name: "简体中文", tag: "zh-Hans" },
  ja: { name: "日本語", tag: "ja" },
};
export type Lang = keyof typeof languages;

// A cookie rather than localStorage, so the server's share pages can read it too (internal/share/lang.go).
const COOKIE = "nexus_lang";
const save = (l: Lang | "") => {
  document.cookie = `${COOKIE}=${l}; path=/; max-age=${l ? 365 * 86400 : 0}; samesite=lax`;
};

const base = (tag: string) => tag.split("-")[0].toLowerCase();
const isLang = (l: string | undefined): l is Lang => !!l && Object.hasOwn(languages, l);

const cookie = document.cookie
  .split("; ")
  .find((c) => c.startsWith(`${COOKIE}=`))
  ?.slice(COOKIE.length + 1);

/** The language chosen in the language menu; "" follows the browser. */
export const chosen: Lang | "" = isLang(cookie) ? cookie : "";
// Safari forgets a script's cookies after a week, so each visit renews it.
if (chosen) save(chosen);

/** The language of this page load. */
export const lang: Lang = chosen || navigator.languages.map(base).find(isLang) || "en";

/** For dates and sorting: the browser's own variant of the language (en-GB), if it has one. */
export const locale = navigator.languages.find((l) => base(l) === lang) ?? languages[lang].tag;

document.documentElement.lang = languages[lang].tag;

/** Changes the language by loading the page again, so texts can be plain constants everywhere. */
export function choose(l: Lang | "") {
  save(l);
  location.reload();
}

/** This language's entry of a set of texts. */
export const pick = <T>(texts: Record<Lang, T>): T => texts[lang];

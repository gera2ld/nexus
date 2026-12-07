import { en } from "./en";
import { ja } from "./ja";
import { pick } from "./lang";
import { viewerText } from "./viewer";
import { zh } from "./zh";

/** The app's texts in the page's language: t.cancel, t.files.itemCount(3). */
export const t = { ...viewerText, ...pick({ en, zh, ja }) };

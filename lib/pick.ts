import type { Lang, Txt } from "./types";

/** The words in the chosen language. Kept apart from i18n so the server can use it too. */
export const pick = (value: Txt, lang: Lang) => (typeof value === "string" ? value : value[lang]);

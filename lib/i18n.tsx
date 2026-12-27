"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Lang, Txt } from "./types";

export const pick = (value: Txt, lang: Lang) => (typeof value === "string" ? value : value[lang]);

interface LangValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  /** Interface text: Arabic first, English second. */
  t: (ar: string, en: string) => string;
  /** Stored text in the chosen language. */
  tv: (value: Txt) => string;
}

const LangContext = createContext<LangValue | null>(null);

export function LangProvider({ initial, children }: { initial: Lang; children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(initial);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    document.cookie = `lang=${lang}; path=/; max-age=31536000; samesite=lax`;
  }, [lang]);

  const value = useMemo<LangValue>(
    () => ({
      lang,
      setLang,
      t: (ar, en) => (lang === "ar" ? ar : en),
      tv: (v) => pick(v, lang),
    }),
    [lang],
  );
  return <LangContext value={value}>{children}</LangContext>;
}

export function useLang() {
  const value = useContext(LangContext);
  if (!value) throw new Error("useLang must be used inside LangProvider");
  return value;
}

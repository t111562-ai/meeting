"use client";

import { useLang } from "@/lib/i18n";
import { cx } from "../ui/cx";

export function LangToggle() {
  const { lang, setLang } = useLang();
  return (
    <div role="group" aria-label="اللغة / Language" className="flex rounded-lg bg-black/25 p-1">
      {(["ar", "en"] as const).map((l) => (
        <button
          key={l} type="button" lang={l} aria-pressed={lang === l} onClick={() => setLang(l)}
          className={cx("min-h-9 flex-1 rounded-md px-3 text-sm font-semibold focus-visible:outline-white", lang === l ? "bg-white text-madder-deep" : "text-white hover:bg-white/10")}
        >
          {l === "ar" ? "عربي" : "English"}
        </button>
      ))}
    </div>
  );
}

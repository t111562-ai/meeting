"use client";

import { useLang } from "@/lib/i18n";

/** The shape of a screen while its data is on the way. */
export function Skeleton() {
  const { t } = useLang();
  return (
    <div role="status" className="grid animate-pulse gap-5">
      <span className="sr-only">{t("جارٍ التحميل…", "Loading…")}</span>
      <div className="h-10 w-56 rounded-xl bg-line" />
      <div className="h-64 rounded-2xl bg-line" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="h-24 rounded-2xl bg-line" />)}</div>
    </div>
  );
}

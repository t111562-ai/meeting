"use client";

import type { ReactNode } from "react";
import { useLang } from "@/lib/i18n";
import { useData } from "@/lib/store";
import type { Data } from "@/lib/types";

/** Waits for the saved data, then draws the screen. */
export function WithData({ children }: { children: (data: Data) => ReactNode }) {
  const data = useData();
  const { t } = useLang();
  if (!data) return <p role="status" className="py-20 text-center text-muted">{t("جارٍ التحميل…", "Loading…")}</p>;
  return children(data);
}

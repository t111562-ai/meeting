"use client";

import type { ReactNode } from "react";
import { useLang } from "@/lib/i18n";
import { reload, useData, useStatus } from "@/lib/store";
import type { Data } from "@/lib/types";
import { Button } from "../ui/Button";
import { PageTitle } from "../ui/Panel";

/** Waits for the database, then draws the screen. */
export function WithData({ children }: { children: (data: Data) => ReactNode }) {
  const data = useData();
  const { loadProblem } = useStatus();
  const { t } = useLang();
  if (data) return children(data);
  if (!loadProblem) return <p role="status" className="py-20 text-center text-muted">{t("جارٍ التحميل…", "Loading…")}</p>;
  const text = {
    setup: {
      title: t("بقيت خطوة لربط قاعدة البيانات", "One step left to connect the database"),
      note: t("أضف المفتاح السري لمشروع Supabase في الملف \u2066.env.local\u2069 بجانب SUPABASE_SECRET_KEY، ثم أعد المحاولة.", "Add your Supabase project's secret key to the .env.local file, next to SUPABASE_SECRET_KEY, then try again."),
    },
    locked: {
      title: t("الموقع مقفل حتى يجهز تسجيل الدخول", "The site is locked until sign-in is ready"),
      note: t("تعمل قاعدة البيانات على جهاز التطوير فقط حالياً.", "For now the database works only on the development computer."),
    },
    failed: {
      title: t("تعذّر الاتصال بقاعدة البيانات", "The database could not be reached"),
      note: t("تحقق من الإنترنت ومن المفتاح السري، ثم أعد المحاولة.", "Check your connection and the secret key, then try again."),
    },
  }[loadProblem];
  return <><PageTitle title={text.title} note={text.note} /><Button onClick={() => void reload()}>{t("إعادة المحاولة", "Try again")}</Button></>;
}

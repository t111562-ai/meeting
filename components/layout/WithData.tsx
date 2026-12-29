"use client";

import type { ReactNode } from "react";
import { useLang } from "@/lib/i18n";
import { reload, useData, useStatus } from "@/lib/store";
import type { Data } from "@/lib/types";
import { Button } from "../ui/Button";
import { PageTitle } from "../ui/Panel";
import { CodeForm } from "./CodeForm";

/** Waits for the database, then draws the screen. */
export function WithData({ children }: { children: (data: Data) => ReactNode }) {
  const data = useData();
  const { loadProblem } = useStatus();
  const { t } = useLang();
  if (data) return children(data);
  if (!loadProblem) return <p role="status" className="py-20 text-center text-muted">{t("جارٍ التحميل…", "Loading…")}</p>;
  if (loadProblem === "code") return <CodeForm />;
  const text = {
    setup: {
      title: t("بقيت خطوة لربط قاعدة البيانات", "One step left to connect the database"),
      note: t("أضف المفتاح السري لمشروع Supabase في الملف \u2066.env.local\u2069 بجانب SUPABASE_SECRET_KEY، ثم أعد المحاولة.", "Add your Supabase project's secret key to the .env.local file, next to SUPABASE_SECRET_KEY, then try again."),
    },
    host: {
      title: t("بقيت خطوة في إعدادات الاستضافة", "One step left in your hosting settings"),
      note: t("أضف SUPABASE_URL وSUPABASE_SECRET_KEY وSITE_CODE (10 أحرف أو أكثر) في إعدادات الاستضافة، ثم أعد النشر.", "Add SUPABASE_URL, SUPABASE_SECRET_KEY and SITE_CODE (10 characters or more) in your hosting settings, then deploy again."),
    },
    failed: {
      title: t("تعذّر الاتصال بقاعدة البيانات", "The database could not be reached"),
      note: t("تحقق من الإنترنت ومن المفتاح السري، ثم أعد المحاولة.", "Check your connection and the secret key, then try again."),
    },
  }[loadProblem];
  return <><PageTitle title={text.title} note={text.note} /><Button onClick={() => void reload()}>{t("إعادة المحاولة", "Try again")}</Button></>;
}

"use client";

import { useEffect } from "react";
import { useLang } from "@/lib/i18n";
import { Button, LinkButton } from "../ui/Button";
import { PageTitle } from "../ui/Panel";

/** Shown in place of a screen that failed. The menu keeps working. */
export function ErrorScreen({ error, retry }: { error: Error; retry: () => void }) {
  const { t } = useLang();
  useEffect(() => console.error(error), [error]);
  return (
    <div role="alert">
      <PageTitle title={t("تعذّر عرض هذه الصفحة", "This page could not be shown")} note={t("ما حُفظ في قاعدة البيانات لم يتأثر. حاول مرة ثانية، وإذا تكرر فأخبر مسؤول الموقع.", "What is saved in the database is not affected. Try again, and tell the site admin if it keeps happening.")} />
      <div className="flex flex-wrap gap-2"><Button onClick={retry}>{t("حاول مرة ثانية", "Try again")}</Button><LinkButton variant="outline" href="/">{t("الرئيسية", "Home")}</LinkButton></div>
    </div>
  );
}

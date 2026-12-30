"use client";

import type { ReactNode } from "react";
import { useLang } from "@/lib/i18n";
import { reload, useData, useStatus } from "@/lib/store";
import type { Data } from "@/lib/types";
import { Button } from "../ui/Button";
import { PageTitle } from "../ui/Panel";
import { SignOutButton } from "../account/SignOutButton";

/** Waits for the database, then draws the screen. */
export function WithData({ children }: { children: (data: Data) => ReactNode }) {
  const data = useData();
  const { loadProblem } = useStatus();
  const { t } = useLang();
  if (data) return children(data);
  if (!loadProblem || loadProblem === "signedOut") return <p role="status" className="py-20 text-center text-muted">{t("جارٍ التحميل…", "Loading…")}</p>;
  const texts = {
    setup: {
      title: t("بقيت خطوة لربط قاعدة البيانات", "One step left to connect the database"),
      note: t("أضف SUPABASE_URL وSUPABASE_PUBLISHABLE_KEY في الإعدادات، ثم أعد المحاولة.", "Add SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY to the settings, then try again."),
    },
    waiting: {
      title: t("حسابك بانتظار الموافقة", "Your account is waiting for approval"),
      note: t("تظهر الاجتماعات هنا بعد أن يوافق المسؤول على حسابك.", "Meetings appear here once an admin approves your account."),
    },
    failed: {
      title: t("تعذّر الاتصال بقاعدة البيانات", "The database could not be reached"),
      note: t("تحقق من الإنترنت، ثم أعد المحاولة.", "Check your connection, then try again."),
    },
  };
  const text = loadProblem === "setup" || loadProblem === "waiting" ? texts[loadProblem] : texts.failed;
  return <><PageTitle title={text.title} note={text.note} /><div className="flex flex-wrap gap-2"><Button onClick={() => void reload()}>{t("إعادة المحاولة", "Try again")}</Button>{loadProblem === "waiting" && <SignOutButton />}</div></>;
}

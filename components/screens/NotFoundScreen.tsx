"use client";

import { useLang } from "@/lib/i18n";
import { LinkButton } from "../ui/Button";
import { PageTitle } from "../ui/Panel";

export function NotFoundScreen() {
  const { t } = useLang();
  return <><PageTitle title={t("الصفحة غير موجودة", "Page not found")} note={t("تحقق من الرابط أو ارجع للرئيسية.", "Check the address or go back home.")} /><LinkButton href="/">{t("الرئيسية", "Home")}</LinkButton></>;
}

"use client";

import Image from "next/image";
import { useLang } from "@/lib/i18n";
import { cx } from "./cx";

/** The commission's own artwork, unchanged. It is always shown on white. */
export function Emblem({ className }: { className?: string }) {
  const { t } = useLang();
  return <Image src="/emblem.png" width={144} height={144} loading="eager" unoptimized alt={t("شعار ديوان الخدمة المدنية", "Civil Service Commission emblem")} className={cx("rounded-lg bg-white", className)} />;
}
export function Logo({ className }: { className?: string }) {
  const { t } = useLang();
  return <Image src="/logo.png" width={214} height={192} loading="eager" unoptimized alt={t("ديوان الخدمة المدنية", "Civil Service Commission")} className={cx("bg-white", className)} />;
}

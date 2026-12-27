"use client";

import { Archive, CalendarDays, ListChecks, LayoutDashboard } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useLang } from "@/lib/i18n";
import { useSaveFailed } from "@/lib/store";
import { WeaveTrim } from "../ui/Weave";
import { cx } from "../ui/cx";
import { LangToggle } from "./LangToggle";

const links = [
  { href: "/", icon: LayoutDashboard, ar: "الرئيسية", en: "Home" },
  { href: "/meetings", icon: CalendarDays, ar: "الاجتماعات", en: "Meetings" },
  { href: "/follow-up", icon: ListChecks, ar: "المتابعة", en: "Follow-up" },
  { href: "/archive", icon: Archive, ar: "الأرشيف", en: "Archive" },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { t } = useLang();
  const path = usePathname();
  const failed = useSaveFailed();
  const isActive = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[14rem_minmax(0,1fr)] print:block">
      <aside className="no-print bg-madder-deep text-white lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col">
        <div className="flex items-center justify-between gap-4 px-4 py-3 lg:flex-col lg:items-stretch lg:px-5 lg:pt-8">
          <Link href="/" className="font-logo text-3xl font-bold leading-tight focus-visible:outline-white lg:text-5xl">{t("محضر", "Mahdar")}</Link>
          <p className="hidden text-sm text-white/80 lg:block">{t("من الدعوة إلى الأرشيف", "From invitation to archive")}</p>
          <div className="lg:hidden"><LangToggle /></div>
        </div>
        <WeaveTrim className="h-4 lg:h-7" />
        <nav aria-label={t("القائمة الرئيسية", "Main menu")} className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 bg-madder-deep pb-[env(safe-area-inset-bottom)] lg:static lg:mt-6 lg:flex lg:flex-col lg:gap-1 lg:px-3">
          {links.map(({ href, icon: Icon, ar, en }) => (
            <Link
              key={href} href={href} aria-current={isActive(href) ? "page" : undefined}
              className={cx(
                "flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-semibold focus-visible:-outline-offset-2 focus-visible:outline-white lg:min-h-12 lg:flex-row lg:justify-start lg:gap-3 lg:rounded-lg lg:px-3 lg:text-base",
                isActive(href) ? "bg-white text-madder-deep" : "text-white hover:bg-white/10",
              )}
            >
              <Icon size={20} aria-hidden />{t(ar, en)}
            </Link>
          ))}
        </nav>
        <div className="mt-auto hidden p-4 lg:block"><LangToggle /></div>
      </aside>
      <main className="mx-auto w-full max-w-6xl px-4 pb-28 pt-6 sm:px-6 lg:px-10 lg:pb-16 lg:pt-10 print:max-w-none print:p-0">
        {failed && (
          <p role="alert" className="no-print mb-4 rounded-lg bg-madder-soft p-3 text-madder">
            {t("تعذّر الحفظ لأن مساحة المتصفح ممتلئة. نزّل نسخة احتياطية من صفحة الأرشيف.", "Saving failed because browser storage is full. Download a backup from the Archive page.")}
          </p>
        )}
        {children}
      </main>
    </div>
  );
}

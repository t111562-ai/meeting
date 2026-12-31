"use client";

import { Archive, CalendarDays, CircleUser, ListChecks, LayoutDashboard } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useLang } from "@/lib/i18n";
import { Emblem } from "../ui/Logo";
import { cx } from "../ui/cx";
import { Assistant } from "../assistant/Assistant";
import { LangToggle } from "./LangToggle";
import { MyName, type Me } from "./MyName";
import { SaveNotices } from "./SaveNotices";

const links = [
  { href: "/", icon: LayoutDashboard, ar: "الرئيسية", en: "Home" },
  { href: "/meetings", icon: CalendarDays, ar: "الاجتماعات", en: "Meetings" },
  { href: "/follow-up", icon: ListChecks, ar: "المتابعة", en: "Follow-up", also: "/reports" },
  { href: "/archive", icon: Archive, ar: "الأرشيف", en: "Archive" },
  { href: "/profile", icon: CircleUser, ar: "حسابي", en: "Profile" },
];

export function AppShell({ me, children }: { me: Me | null; children: ReactNode }) {
  const { t } = useLang();
  const path = usePathname();
  if (path === "/login" || path === "/reset") return <main>{children}</main>;
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] print:block">
      <aside className="no-print lattice bg-brand-deep text-white lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col">
        <div className="flex items-center justify-between gap-4 px-4 py-3 lg:px-6 lg:pb-8 lg:pt-8">
          <Link href="/" className="flex items-center gap-3 rounded-lg font-logo text-2xl font-bold leading-tight focus-visible:outline-white lg:text-3xl"><Emblem className="size-11 p-0.5 lg:size-14" />{t("محضر", "Mahdar")}</Link>
          <div className="lg:hidden"><LangToggle /></div>
        </div>
        <nav aria-label={t("القائمة الرئيسية", "Main menu")} className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] text-muted lg:static lg:flex lg:flex-col lg:gap-1 lg:border-0 lg:bg-transparent lg:px-3 lg:text-white/85">
          {links.map(({ href, icon: Icon, ar, en, also }) => {
            const active = href === "/" ? path === "/" : path.startsWith(href) || (!!also && path.startsWith(also));
            return (
              <Link
                key={href} href={href} aria-current={active ? "page" : undefined}
                className={cx(
                  "group flex min-h-16 flex-col items-center justify-center gap-0.5 text-xs font-semibold transition-colors focus-visible:-outline-offset-2 lg:min-h-12 lg:flex-row lg:justify-start lg:gap-3 lg:rounded-xl lg:px-3 lg:text-base lg:focus-visible:outline-white",
                  active ? "text-brand-deep lg:bg-white/12 lg:text-white" : "hover:text-ink lg:hover:bg-white/8 lg:hover:text-white",
                )}
              >
                <span className={cx("grid h-8 w-14 place-items-center rounded-full transition-colors lg:size-9 lg:rounded-lg", active && "bg-gold text-brand-deep")}><Icon size={20} aria-hidden /></span>{t(ar, en)}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto hidden p-5 lg:block"><LangToggle /></div>
      </aside>
      <main className="mx-auto w-full max-w-7xl px-4 pb-28 pt-4 sm:px-6 lg:px-10 lg:pb-16 lg:pt-6 print:max-w-none print:p-0">
        {me && <MyName me={me} />}
        <SaveNotices />
        {children}
      </main>
      {me && <Assistant />}
    </div>
  );
}

"use client";

import type { ReactNode } from "react";
import { useLang } from "@/lib/i18n";
import { AgendaBar } from "../ui/AgendaBar";
import { Logo } from "../ui/Logo";
import { LangToggle } from "./LangToggle";

const bar = [5, 2, 3, 4].map((minutes, i) => ({ id: String(i), minutes }));

/** The page before signing in: what the site is on one side, the form on the other. */
export function AuthLayout({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  const { t } = useLang();
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <section className="lattice on-dark flex flex-col gap-6 bg-brand-deep p-6 sm:p-10 lg:justify-between lg:p-14">
        <div className="max-w-56 self-end"><LangToggle /></div>
        <div>
          <p className="font-logo text-5xl font-bold leading-tight lg:text-7xl">{t("محضر", "Mahdar")}</p>
          <p className="mt-2 max-w-[32ch] text-lg text-muted lg:text-xl">{t("اجتماعاتك من الدعوة إلى المحضر الموقّع، في مكان واحد.", "Your meetings, from invitation to signed minutes, in one place.")}</p>
          <AgendaBar agenda={bar} className="mt-6 hidden h-2 max-w-sm lg:flex" />
        </div>
        <p className="hidden text-sm text-muted lg:block">{t("ديوان الخدمة المدنية", "Civil Service Commission")}</p>
      </section>
      <section className="flex flex-col items-center justify-center bg-surface px-4 py-8 sm:px-8 lg:py-14">
        <div className="w-full max-w-md">
          <Logo className="mb-6 h-32 w-auto lg:h-40" />
          <h1 className="font-display text-3xl font-bold">{title}</h1>
          {note && <p className="mt-1 text-muted">{note}</p>}
          <div className="mt-6">{children}</div>
        </div>
      </section>
    </div>
  );
}

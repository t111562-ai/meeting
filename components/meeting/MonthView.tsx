"use client";

import { ChevronLeft, ChevronRight, Lock } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { endTime, fmtDate, fmtDay, fmtMonthYear, fmtTime, fmtWeekday, monthDays, toISO, today } from "@/lib/format";
import { useLang } from "@/lib/i18n";
import { byDate, phase, phaseLabels } from "@/lib/meeting";
import { place } from "@/lib/message";
import type { Booking, Meeting } from "@/lib/types";
import { Badge } from "../ui/Badge";
import { Button, IconButton } from "../ui/Button";
import { Panel } from "../ui/Panel";
import { cx } from "../ui/cx";
import { PrivateMark } from "./Privacy";

/** A month at a glance, and what takes up the rooms on the chosen day. */
export function MonthView({ meetings, bookings }: { meetings: Meeting[]; bookings: Booking[] }) {
  const { t, tv, lang } = useLang();
  const [month, setMonth] = useState(() => today().slice(0, 7));
  const [day, setDay] = useState(today);
  const days = monthDays(month);
  const on = (date: string) => meetings.filter((m) => m.date === date).sort(byDate);
  const taken = (date: string) => bookings.filter((b) => b.date === date).sort((a, b) => a.time.localeCompare(b.time));
  const move = (by: number) => {
    const [y, m] = month.split("-").map(Number);
    const next = toISO(new Date(y, m - 1 + by, 1));
    setMonth(next.slice(0, 7));
    setDay(next.slice(0, 7) === today().slice(0, 7) ? today() : next);
  };
  const [Back, Next] = lang === "ar" ? [ChevronRight, ChevronLeft] : [ChevronLeft, ChevronRight];
  const span = (time: string, minutes: number) => `${fmtTime(time, lang)} – ${fmtTime(endTime(time, minutes), lang)}`;
  const list = on(day);
  const hidden = taken(day);
  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] xl:items-start">
      <Panel className="p-3 sm:p-5">
        <div className="mb-3 flex items-center gap-1">
          <h2 className="me-auto font-display text-xl font-semibold" aria-live="polite">{fmtMonthYear(`${month}-01`, lang)}</h2>
          <Button variant="quiet" className="px-2" onClick={() => { setMonth(today().slice(0, 7)); setDay(today()); }}>{t("اليوم", "Today")}</Button>
          <IconButton label={t("الشهر السابق", "Previous month")} onClick={() => move(-1)}><Back size={20} /></IconButton>
          <IconButton label={t("الشهر التالي", "Next month")} onClick={() => move(1)}><Next size={20} /></IconButton>
        </div>
        <div aria-hidden className="grid grid-cols-7 gap-1 pb-1 text-center text-xs font-semibold text-muted">
          {days.slice(0, 7).map((d) => <span key={d}><span className="sm:hidden">{fmtWeekday(d, lang, "narrow")}</span><span className="hidden sm:inline">{fmtWeekday(d, lang, "long")}</span></span>)}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {days.map((d) => {
            const own = on(d);
            const count = own.length + taken(d).length;
            return (
              <button
                key={d} type="button" aria-pressed={d === day} aria-current={d === today() ? "date" : undefined} onClick={() => setDay(d)}
                aria-label={`${fmtDate(d, lang)}${count ? t(`، الاجتماعات ${count}`, `, ${count} meetings`) : ""}`}
                className={cx("flex min-h-14 min-w-0 flex-col items-center gap-1 rounded-xl p-1 text-start transition-colors sm:min-h-24 sm:items-stretch sm:p-1.5", d === day ? "bg-gold-soft ring-2 ring-gold" : "bg-ground hover:bg-stone-soft")}
              >
                <span className={cx("grid size-7 place-items-center rounded-full text-sm font-semibold", d === today() ? "bg-brand text-white" : d.slice(0, 7) !== month && "text-muted")}>{fmtDay(d)}</span>
                {count > 0 && <span className="flex gap-0.5 sm:hidden">{Array.from({ length: Math.min(count, 3) }, (_, i) => <span key={i} className="size-1.5 rounded-full bg-gold-ink" />)}</span>}
                <span className="hidden min-w-0 gap-1 sm:grid">
                  {own.slice(0, 2).map((m) => <span key={m.id} className="truncate rounded-md bg-surface px-1.5 py-0.5 text-xs font-semibold">{tv(m.title)}</span>)}
                  {count > Math.min(own.length, 2) && <span className="px-1.5 text-xs text-muted">{t("غيرها", "More")}: {count - Math.min(own.length, 2)}</span>}
                </span>
              </button>
            );
          })}
        </div>
      </Panel>
      <Panel title={fmtDate(day, lang)}>
        {!list.length && !hidden.length && <p className="text-muted">{t("لا توجد اجتماعات في هذا اليوم.", "No meetings on this day.")}</p>}
        <ul className="divide-y divide-line">
          {list.map((m) => (
            <li key={m.id} className="grid gap-1 py-3 first:pt-0 last:pb-0">
              <Link href={`/meetings/${m.id}`} className="font-semibold text-link underline">{tv(m.title)}</Link>
              <p className="text-sm text-muted">{span(m.time, m.duration)} · {place(m, lang)}</p>
              <p className="flex flex-wrap gap-1.5"><Badge label={phaseLabels[phase(m)]} />{m.isPrivate && <PrivateMark />}</p>
            </li>
          ))}
          {hidden.map((b, i) => (
            <li key={i} className="grid gap-1 py-3 first:pt-0 last:pb-0">
              <b className="flex items-center gap-2"><Lock size={16} aria-hidden />{t("قاعة محجوزة لاجتماع سري", "Room taken by a private meeting")}</b>
              <p className="text-sm text-muted">{span(b.time, b.duration)} · {[b.building, b.room].join(t("، ", ", "))}</p>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}

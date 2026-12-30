"use client";

import { CalendarDays, Clock, Hourglass, Link2, MapPin, DoorOpen } from "lucide-react";
import { endTime, fmtDate, fmtDuration, fmtTime } from "@/lib/format";
import { useLang } from "@/lib/i18n";
import type { Meeting } from "@/lib/types";

/** Date, time, duration, location and room. */
export function MeetingFacts({ meeting: m }: { meeting: Meeting }) {
  const { t, tv, lang } = useLang();
  const facts = [
    { icon: CalendarDays, label: t("الموعد", "Date"), value: fmtDate(m.date, lang) },
    { icon: Clock, label: t("التوقيت", "Time"), value: `${fmtTime(m.time, lang)} – ${fmtTime(endTime(m.time, m.duration), lang)}` },
    { icon: Hourglass, label: t("المدة", "Duration"), value: fmtDuration(m.duration, lang) },
    ...(m.mode !== "online"
      ? [{ icon: MapPin, label: t("المكان", "Location"), value: tv(m.building) }, { icon: DoorOpen, label: t("القاعة", "Room"), value: tv(m.room) }]
      : []),
  ];
  return (
    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
      {facts.map(({ icon: Icon, label, value }) => (
        <div key={label} className="flex min-w-0 gap-3">
          <Icon size={20} aria-hidden className="mt-1 shrink-0 text-gold-ink" />
          <div className="min-w-0"><dt className="text-sm text-muted">{label}</dt><dd className="font-semibold">{value}</dd></div>
        </div>
      ))}
      {m.mode !== "inPerson" && m.link && (
        <div className="flex min-w-0 gap-3">
          <Link2 size={20} aria-hidden className="mt-1 shrink-0 text-gold-ink" />
          <div className="min-w-0"><dt className="text-sm text-muted">{t("الحضور عن بُعد", "Join online")}</dt>
            <dd><a href={m.link} target="_blank" rel="noreferrer" dir="ltr" className="break-all font-semibold text-indigo underline">{m.link}</a></dd></div>
        </div>
      )}
    </dl>
  );
}

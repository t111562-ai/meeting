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
    <dl className="grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-[repeat(auto-fit,minmax(13.5rem,1fr))] sm:gap-x-6">
      {facts.map(({ icon: Icon, label, value }) => (
        <div key={label} className="flex min-w-0 gap-2 sm:gap-3">
          <Icon size={20} aria-hidden className="mt-1 shrink-0 text-accent" />
          <div className="min-w-0"><dt className="text-sm text-muted">{label}</dt><dd className="font-semibold">{value}</dd></div>
        </div>
      ))}
      {m.mode !== "inPerson" && m.link && (
        <div className="flex min-w-0 gap-2 sm:gap-3">
          <Link2 size={20} aria-hidden className="mt-1 shrink-0 text-accent" />
          <div className="min-w-0"><dt className="text-sm text-muted">{t("الحضور عن بُعد", "Join online")}</dt>
            <dd><a href={m.link} target="_blank" rel="noreferrer" title={m.link} className="font-semibold text-link underline"><span className="print:hidden">{t("فتح رابط الاجتماع", "Open meeting link")}</span><span className="hidden break-all print:inline">{m.link}</span></a></dd></div>
        </div>
      )}
    </dl>
  );
}

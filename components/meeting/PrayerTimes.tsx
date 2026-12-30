"use client";

import { fmtTime } from "@/lib/format";
import { useLang } from "@/lib/i18n";
import { during, usePrayerTimes } from "@/lib/prayer";
import type { Meeting } from "@/lib/types";

/** Dhuhr and Asr in Kuwait on the meeting day, with a warning when one falls inside the meeting. */
export function PrayerTimes({ meeting: m }: { meeting: Pick<Meeting, "date" | "time" | "duration"> }) {
  const { t, lang } = useLang();
  const times = usePrayerTimes(m.date);
  if (!m.date) return null;
  const prayers = times ? [{ name: t("الظهر", "Dhuhr"), at: times.dhuhr }, { name: t("العصر", "Asr"), at: times.asr }] : [];
  const inside = prayers.filter((p) => during(p.at, m.time, m.duration));
  return (
    <div className="mt-5 border-t border-line pt-4">
      <h3 className="text-sm font-semibold text-accent">{t("مواقيت الصلاة في الكويت يوم الاجتماع", "Prayer times in Kuwait on the meeting day")}</h3>
      {times === undefined && <p role="status" className="text-sm text-muted">{t("جارٍ جلب المواقيت…", "Getting prayer times…")}</p>}
      {times === null && <p role="status" className="text-sm text-muted">{t("تعذّر جلب المواقيت. تحقق من الإنترنت ثم حدّث الصفحة.", "Prayer times could not be loaded. Check your connection, then refresh.")}</p>}
      {prayers.length > 0 && (
        <dl className="mt-1 flex flex-wrap gap-x-8 gap-y-1">
          {prayers.map((p) => (
            <div key={p.name} className="flex items-baseline gap-2"><dt className="text-muted">{p.name}</dt><dd className="text-lg font-bold">{fmtTime(p.at, lang)}</dd></div>
          ))}
        </dl>
      )}
      {inside.length > 0 && (
        <p role="status" className="mt-3 rounded-lg bg-saffron-soft p-3 text-sm text-saffron-ink">
          {t(`يدخل وقت الصلاة أثناء الاجتماع: ${inside.map((p) => p.name).join("، ")}. خصص استراحة أو غيّر الموعد.`, `Prayer time falls during the meeting: ${inside.map((p) => p.name).join(", ")}. Plan a break or change the time.`)}
        </p>
      )}
    </div>
  );
}

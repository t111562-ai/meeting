"use client";

import Link from "next/link";
import { fmtDay, fmtMonth, fmtRelative, fmtTime } from "@/lib/format";
import { useLang } from "@/lib/i18n";
import { typeLabels } from "@/lib/labels";
import { phase, phaseLabels } from "@/lib/meeting";
import { place } from "@/lib/message";
import type { Meeting } from "@/lib/types";
import { Badge } from "../ui/Badge";
import { Weave } from "../ui/Weave";

export function MeetingCard({ meeting: m }: { meeting: Meeting }) {
  const { t, tv, lang } = useLang();
  const now = phase(m);
  return (
    <Link href={`/meetings/${m.id}`} className="group block h-full overflow-hidden rounded-xl border border-line bg-surface transition-colors hover:border-gold">
      <Weave agenda={m.agenda} className="h-7" />
      <div className="flex gap-4 p-4">
        <div className="w-14 shrink-0 text-center">
          <span className="block font-display text-4xl font-bold leading-none text-gold-ink">{fmtDay(m.date)}</span>
          <span className="text-sm text-muted">{fmtMonth(m.date, lang)} {m.date.slice(0, 4)}</span>
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-lg font-semibold leading-snug group-hover:text-gold-ink">{tv(m.title)}</h3>
          <p className="text-sm text-muted">{fmtTime(m.time, lang)} · {place(m, lang)}</p>
          {now === "archived"
            ? <p className="text-sm text-muted">{t("التوصيات", "Recommendations")}: {m.recs.length} · {t("الحضور", "Present")}: {m.participants.filter((p) => p.presence === "present" || p.presence === "late").length}</p>
            : <p className="text-sm font-semibold text-indigo">{fmtRelative(m.date, lang)}</p>}
          <div className="mt-2 flex flex-wrap items-center gap-2"><Badge label={phaseLabels[now]} /><Badge label={typeLabels[m.type]} /><bdi className="text-xs text-muted">{m.ref}</bdi></div>
        </div>
      </div>
    </Link>
  );
}

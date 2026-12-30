"use client";

import { Clock, MapPin, Users } from "lucide-react";
import Link from "next/link";
import { fmtDay, fmtMonth, fmtRelative, fmtTime } from "@/lib/format";
import { useLang } from "@/lib/i18n";
import { typeLabels } from "@/lib/labels";
import { attended, phase, phaseLabels } from "@/lib/meeting";
import { place } from "@/lib/message";
import type { Meeting } from "@/lib/types";
import { AgendaBar } from "../ui/AgendaBar";
import { Badge } from "../ui/Badge";
import { PrivateMark } from "./Privacy";

export function MeetingCard({ meeting: m }: { meeting: Meeting }) {
  const { t, tv, lang } = useLang();
  const now = phase(m);
  const line = "flex min-w-0 items-start gap-2 text-sm text-muted";
  return (
    <Link href={`/meetings/${m.id}`} className="group flex h-full flex-col rounded-2xl bg-surface p-4 shadow-card transition-shadow hover:shadow-lift sm:p-5">
      <div className="flex gap-4">
        <div className="h-fit w-16 shrink-0 rounded-xl bg-gold-soft py-2 text-center text-gold-ink">
          <span className="block font-display text-3xl font-bold leading-tight">{fmtDay(m.date)}</span>
          <span className="block text-xs font-semibold">{fmtMonth(m.date, lang)}</span>
          <span className="block text-xs">{m.date.slice(0, 4)}</span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5"><Badge label={phaseLabels[now]} /><Badge label={typeLabels[m.type]} />{m.isPrivate && <PrivateMark />}</div>
          <h3 className="mt-1.5 font-display text-lg font-semibold leading-snug group-hover:text-gold-ink">{tv(m.title)}</h3>
          <div className="mt-2 grid gap-1">
            <p className={line}><Clock size={15} aria-hidden className="mt-1 shrink-0" />{fmtTime(m.time, lang)}{now !== "archived" && ` · ${fmtRelative(m.date, lang)}`}</p>
            <p className={line}><MapPin size={15} aria-hidden className="mt-1 shrink-0" />{place(m, lang)}</p>
            <p className={line}><Users size={15} aria-hidden className="mt-1 shrink-0" />{now === "archived"
              ? t(`الحضور ${m.participants.filter(attended).length} من ${m.participants.length} · التوصيات ${m.recs.length}`, `${m.participants.filter(attended).length} of ${m.participants.length} present · ${m.recs.length} recommendations`)
              : t(`المدعوون ${m.participants.length}`, `${m.participants.length} invited`)}</p>
          </div>
        </div>
      </div>
      <div className="mt-auto flex items-center gap-3 pt-4"><AgendaBar agenda={m.agenda} className="h-1.5 flex-1" /><bdi className="text-xs text-muted">{m.ref}</bdi></div>
    </Link>
  );
}

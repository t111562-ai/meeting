"use client";

import { Bell, BellDot, CheckCheck } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { fmtDate, fmtStamp, fmtTime } from "@/lib/format";
import { useLang } from "@/lib/i18n";
import type { Tone } from "@/lib/labels";
import { newsText } from "@/lib/news";
import { readNews, useData } from "@/lib/store";
import type { Data, News } from "@/lib/types";
import { Button } from "../ui/Button";
import { cx } from "../ui/cx";

const dots: Record<Tone, string> = { brand: "bg-gold", madder: "bg-madder", indigo: "bg-indigo", saffron: "bg-saffron", palm: "bg-palm", stone: "bg-stone" };

function Item({ news: n, data, onOpen }: { news: News; data: Data; onOpen: () => void }) {
  const { t, tv, lang } = useLang();
  const text = newsText(n);
  const m = data.meetings.find((x) => x.id === n.meetingId);
  const when = m && ["invited", "changed", "reminder"].includes(n.kind) ? `${fmtDate(m.date, lang)} · ${fmtTime(m.time, lang)}` : "";
  return (
    <li>
      <Link href={text.href} onClick={() => { readNews(n.id); onOpen(); }} className={cx("flex gap-3 rounded-xl p-3 transition-colors hover:bg-stone-soft", !n.isRead && "bg-gold-soft")}>
        <span aria-hidden className={cx("mt-2 size-2.5 shrink-0 rounded-full", dots[text.tone])} />
        <span className="min-w-0 flex-1">
          <b className="block break-words leading-snug">{t(text.title.ar, text.title.en)}{!n.isRead && <span className="sr-only"> ({t("جديد", "new")})</span>}</b>
          {tv(n.title) && <span className="block break-words text-sm">{tv(n.title)}</span>}
          {when && <span className="block text-sm font-semibold">{when}</span>}
          {text.note && <span dir="auto" className="line-clamp-3 whitespace-pre-line break-words text-sm">{t(text.note.ar, text.note.en)}</span>}
          <span className="block text-xs text-muted">{fmtStamp(n.at, lang)}</span>
        </span>
      </Link>
    </li>
  );
}

/** What happened in this person's meetings, at the top of every screen. */
export function NewsBell() {
  const { t } = useLang();
  const data = useData();
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); box.current?.querySelector("button")?.focus(); } };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", key); };
  }, [open]);
  if (!data) return null;
  const unread = data.notices.filter((n) => !n.isRead).length;
  const Icon = unread ? BellDot : Bell;
  return (
    <div ref={box} className="relative shrink-0">
      <button
        type="button" aria-expanded={open} aria-label={unread ? t(`الإشعارات، الجديد منها ${unread}`, `Notifications, ${unread} new`) : t("الإشعارات", "Notifications")} onClick={() => setOpen(!open)}
        className="relative grid size-11 place-items-center rounded-full bg-surface shadow-card transition-colors hover:bg-stone-soft"
      >
        <Icon size={21} aria-hidden />
        {unread > 0 && <span aria-hidden className="absolute -end-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-madder px-1 text-xs font-bold text-white">{unread > 9 ? "9+" : unread}</span>}
      </button>
      {open && (
        <section aria-label={t("الإشعارات", "Notifications")} className="fixed inset-x-3 top-20 z-30 flex max-h-[70dvh] flex-col rounded-2xl bg-surface shadow-lift ring-1 ring-line sm:absolute sm:inset-x-auto sm:end-0 sm:top-13 sm:w-96">
          <header className="flex min-h-14 items-center justify-between gap-2 border-b border-line px-4 py-2">
            <h2 className="font-display text-lg font-semibold">{t("الإشعارات", "Notifications")}</h2>
            {unread > 0 && <Button variant="quiet" className="px-2" onClick={() => readNews()}><CheckCheck size={16} aria-hidden />{t("تعليم الكل كمقروء", "Mark all as read")}</Button>}
          </header>
          {data.notices.length ? <ul className="grid gap-1 overflow-y-auto p-2">{data.notices.map((n) => <Item key={n.id} news={n} data={data} onOpen={() => setOpen(false)} />)}</ul> : <p className="p-5 text-muted">{t("لا توجد إشعارات.", "No notifications.")}</p>}
        </section>
      )}
    </div>
  );
}

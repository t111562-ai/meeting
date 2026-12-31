"use client";

import { Lock, PenLine, Printer } from "lucide-react";
import { useState } from "react";
import { daysUntil, fmtDate, fmtStamp, fmtTime, nowTime } from "@/lib/format";
import { useLang } from "@/lib/i18n";
import { presenceLabels, roleLabels } from "@/lib/labels";
import { attended, minutesSigned } from "@/lib/meeting";
import { place } from "@/lib/message";
import { setAttendance, signAttendance, useData } from "@/lib/store";
import type { Meeting, Participant, Presence } from "@/lib/types";
import { Avatar } from "../ui/Avatar";
import { Button } from "../ui/Button";
import { Choice, Input } from "../ui/Fields";
import { Logo } from "../ui/Logo";
import { Panel } from "../ui/Panel";
import { QuorumLine } from "./Quorum";
import { AttendanceSheet } from "./AttendanceSheet";
import { SignatureDialog, SignatureMark, SignedVia } from "./Signature";
import { UnsignButton } from "./Unsign";

export function AttendanceTab({ meeting: m }: { meeting: Meeting }) {
  const { t, tv, lang } = useLang();
  const [signing, setSigning] = useState<Participant | null>(null);
  const here = m.participants.filter(attended).length;
  const signedCount = m.participants.filter((p) => p.signature).length;

  const meId = useData()?.me.personId;
  const started = daysUntil(m.date) <= 0;
  const locked = minutesSigned(m);

  const mark = (p: Participant, presence: Presence) => setAttendance(m.id, p.id, presence, p.arrivedAt || nowTime());
  const sign = (p: Participant, drawing: string) => { signAttendance(m.id, p.id, drawing, nowTime()); setSigning(null); };
  /** Someone with an account draws their signature only from it. An organiser may still record a paper one. */
  const signButton = (p: Participant) =>
    p.hasAccount && p.id !== meId
      ? <div><span className="block text-sm text-muted">{t("يوقّع من حسابه", "Signs from their account")}</span><Button variant="quiet" className="px-0" onClick={() => sign(p, "paper")}>{t("وقّع ورقياً", "Signed on paper")}</Button></div>
      : <Button variant="outline" onClick={() => setSigning(p)}><PenLine size={18} />{t("توقيع", "Sign")}</Button>;

  return (
    <>
      <Panel
        className="no-print" title={t("كشف الحضور والتوقيعات", "Attendance and signatures")}
        note={t(`الحاضرون ${here} من ${m.participants.length} · التوقيعات ${signedCount}`, `Present ${here} of ${m.participants.length} · Signatures ${signedCount}`)}
        action={<Button variant="outline" onClick={() => window.print()}><Printer size={18} />{t("طباعة الكشف", "Print sheet")}</Button>}
      >
        <QuorumLine meeting={m} className="mb-4" />
        {!started && <p className="mb-4 text-sm text-muted">{t("يُفتح التوقيع يوم الاجتماع. يمكنك طباعة الكشف من الآن.", "Signing opens on the meeting day. You can print the sheet now.")}</p>}
        <p className="mb-4 flex items-start gap-2 text-sm text-muted"><Lock size={16} aria-hidden className="mt-1 shrink-0" />{locked ? t("الحضور مقفل لأن المحضر موقّع.", "Attendance is locked because the minutes are signed.") : t("من وقّع لا يُسجل غائباً ولا يُحذف توقيعه إلا بموافقة مسؤول الموقع.", "Someone who signed cannot be marked away, or have the signature removed, unless a site admin agrees.")}</p>
        <ul className="divide-y divide-line">
          {m.participants.map((p) => (
            <li key={p.id} className="grid gap-3 py-4 first:pt-0 last:pb-0 lg:grid-cols-[minmax(0,1fr)_auto_9.5rem_10rem] lg:items-center">
              <div className="flex min-w-0 items-center gap-3"><Avatar name={tv(p.name)} /><div className="min-w-0"><b>{tv(p.name)}</b><span className="block text-sm text-muted">{[t(roleLabels[p.role].ar, roleLabels[p.role].en), tv(p.title)].filter(Boolean).join(" · ")}</span></div></div>
              <Choice name={t(`حضور ${tv(p.name)}`, `Attendance of ${tv(p.name)}`)} value={p.presence} labels={presenceLabels} disabled={(v) => locked || (!!p.signature && (v === "absent" || v === "excused"))} onChange={(v) => mark(p, v)} />
              <div className={attended(p) ? "" : "hidden lg:block"}>
                {attended(p) && <Input type="time" className="max-w-38 px-2" disabled={locked} aria-label={t(`وقت حضور ${tv(p.name)}`, `Arrival time of ${tv(p.name)}`)} value={p.arrivedAt} onChange={(e) => p.presence && setAttendance(m.id, p.id, p.presence, e.target.value)} />}
              </div>
              <div className="flex min-h-12 items-center gap-1">
                {p.signature ? (
                  <><div className="min-w-0"><SignatureMark value={p.signature} name={tv(p.name)} className="h-12 w-20" /><SignedVia via={p.signedVia} />{p.signedAt && <span className="block text-xs text-muted">{fmtStamp(p.signedAt, lang)}</span>}<UnsignButton meeting={m} personId={p.id} className="px-0" /></div></>
                ) : !started || p.presence === "absent" || p.presence === "excused" ? null : signButton(p)}
              </div>
            </li>
          ))}
        </ul>
      </Panel>
      <div className="print-only">
        <Logo className="mb-3 h-28 w-auto" />
        <h1 className="font-display text-2xl font-bold">{t("كشف حضور وتوقيعات", "Attendance and signature sheet")}</h1>
        <p className="font-semibold">{tv(m.title)} ({m.ref})</p>
        <p className="mb-4">{fmtDate(m.date, lang)} · {fmtTime(m.time, lang)} · {place(m, lang)}</p>
        <AttendanceSheet meeting={m} />
      </div>
      {signing && (
        <SignatureDialog
          name={tv(signing.name)} lockNote onClose={() => setSigning(null)}
          onSave={(v) => sign(signing, v)} onPaper={() => sign(signing, "paper")}
        />
      )}
    </>
  );
}

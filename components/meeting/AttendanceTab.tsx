"use client";

import { PenLine, Printer } from "lucide-react";
import { useState } from "react";
import { fmtDate, fmtTime, nowTime } from "@/lib/format";
import { useLang } from "@/lib/i18n";
import { presenceLabels, roleLabels } from "@/lib/labels";
import { attended } from "@/lib/meeting";
import { place } from "@/lib/message";
import { updateMeeting } from "@/lib/store";
import type { Meeting, Participant, Presence } from "@/lib/types";
import { Button } from "../ui/Button";
import { Choice, Input } from "../ui/Fields";
import { Panel } from "../ui/Panel";
import { WeaveTrim } from "../ui/Weave";
import { AttendanceSheet } from "./AttendanceSheet";
import { SignatureDialog, SignatureMark } from "./Signature";

export function AttendanceTab({ meeting: m }: { meeting: Meeting }) {
  const { t, tv, lang } = useLang();
  const [signing, setSigning] = useState<Participant | null>(null);
  const here = m.participants.filter(attended).length;
  const signedCount = m.participants.filter((p) => p.signature).length;
  const enough = here * 2 > m.participants.length;

  /** Attendance is part of the signed minutes, so changing it clears their approval. */
  const set = (id: string, patch: Partial<Participant>) =>
    updateMeeting(m.id, (x) => ({ participants: x.participants.map((p) => (p.id === id ? { ...p, ...patch } : p)), chairSignature: null, secretarySignature: null }));
  const mark = (p: Participant, presence: Presence) =>
    set(p.id, presence === "present" || presence === "late" ? { presence, arrivedAt: p.arrivedAt || nowTime() } : { presence, arrivedAt: "", signature: null });

  return (
    <>
      <Panel
        className="no-print" title={t("كشف الحضور والتوقيعات", "Attendance and signatures")}
        note={t(`الحاضرون ${here} من ${m.participants.length} · التوقيعات ${signedCount}`, `Present ${here} of ${m.participants.length} · Signatures ${signedCount}`)}
        action={<Button variant="outline" onClick={() => window.print()}><Printer size={18} />{t("طباعة الكشف", "Print sheet")}</Button>}
      >
        <p className={`mb-4 rounded-lg p-3 text-sm font-semibold ${enough ? "bg-palm-soft text-palm" : "bg-saffron-soft text-saffron-ink"}`}>
          {enough ? t("حضر أكثر من نصف المشاركين.", "More than half of the participants are present.") : t("لم يحضر أكثر من نصف المشاركين بعد.", "Half or fewer of the participants are present so far.")}
        </p>
        <ul className="divide-y divide-line">
          {m.participants.map((p) => (
            <li key={p.id} className="grid gap-3 py-4 first:pt-0 last:pb-0 lg:grid-cols-[minmax(0,1fr)_auto_9.5rem_10rem] lg:items-center">
              <div className="min-w-0"><b>{tv(p.name)}</b><span className="block text-sm text-muted">{[t(roleLabels[p.role].ar, roleLabels[p.role].en), tv(p.title)].filter(Boolean).join(" · ")}</span></div>
              <Choice name={t(`حضور ${tv(p.name)}`, `Attendance of ${tv(p.name)}`)} value={p.presence} labels={presenceLabels} onChange={(v) => mark(p, v)} />
              <div className={attended(p) ? "" : "hidden lg:block"}>
                {attended(p) && <Input type="time" className="max-w-38 px-2" aria-label={t(`وقت حضور ${tv(p.name)}`, `Arrival time of ${tv(p.name)}`)} value={p.arrivedAt} onChange={(e) => set(p.id, { arrivedAt: e.target.value })} />}
              </div>
              <div className="flex min-h-12 items-center gap-1">
                {p.signature ? (
                  <><SignatureMark value={p.signature} name={tv(p.name)} className="h-12 w-20" /><Button variant="quiet" className="px-2" onClick={() => setSigning(p)}>{t("إعادة", "Redo")}</Button></>
                ) : p.presence === "absent" || p.presence === "excused" ? null : (
                  <Button variant="outline" onClick={() => setSigning(p)}><PenLine size={18} />{t("توقيع", "Sign")}</Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </Panel>
      <div className="print-only">
        <WeaveTrim className="mb-4 h-6" />
        <h1 className="font-display text-2xl font-bold">{t("كشف حضور وتوقيعات", "Attendance and signature sheet")}</h1>
        <p className="font-semibold">{tv(m.title)} ({m.ref})</p>
        <p className="mb-4">{fmtDate(m.date, lang)} · {fmtTime(m.time, lang)} · {place(m, lang)}</p>
        <AttendanceSheet meeting={m} />
      </div>
      {signing && (
        <SignatureDialog
          name={tv(signing.name)} onClose={() => setSigning(null)}
          onSave={(signature) => {
            set(signing.id, { signature, presence: attended(signing) ? signing.presence : "present", arrivedAt: signing.arrivedAt || nowTime() });
            setSigning(null);
          }}
        />
      )}
    </>
  );
}

"use client";

import { PenLine } from "lucide-react";
import { useState } from "react";
import { daysUntil, nowTime } from "@/lib/format";
import { useLang } from "@/lib/i18n";
import { roleLabels, rsvpLabels } from "@/lib/labels";
import { setReply, signAttendance, useData } from "@/lib/store";
import type { Meeting, Rsvp } from "@/lib/types";
import { Button } from "../ui/Button";
import { Choice } from "../ui/Fields";
import { Panel } from "../ui/Panel";
import { SignatureDialog, SignatureMark } from "./Signature";
import { MyVotes } from "./Votes";

const answers = { yes: rsvpLabels.yes, no: rsvpLabels.no } as Record<Rsvp, (typeof rsvpLabels)[Rsvp]>;

/** What the signed-in participant does for themselves: reply before the day, sign on it. */
export function MyPart({ meeting: m }: { meeting: Meeting }) {
  const { t, tv } = useLang();
  const data = useData();
  const [signing, setSigning] = useState(false);
  const me = m.participants.find((p) => p.id === data?.me.personId);
  if (!me || m.archivedAt) return null;
  const started = daysUntil(m.date) <= 0;
  const away = me.presence === "absent" || me.presence === "excused";
  return (
    <Panel className="no-print mb-5 ring-2 ring-gold" title={t("مشاركتك في الاجتماع", "Your part in this meeting")} note={t(`صفتك: ${roleLabels[me.role].ar}`, `Your role: ${roleLabels[me.role].en}`)}>
      <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
        <div><p className="mb-1 text-sm font-semibold">{t("هل ستحضر؟", "Will you attend?")}</p><Choice name={t("ردك على الدعوة", "Your reply")} value={me.rsvp} labels={answers} onChange={(v) => setReply(m.id, me.id, v)} /></div>
        <div>
          <p className="mb-1 text-sm font-semibold">{t("توقيع الحضور", "Attendance signature")}</p>
          {me.signature ? <SignatureMark value={me.signature} name={tv(me.name)} />
            : away ? <p className="text-muted">{t("سُجلت غائباً أو معتذراً. راجع المنظم إذا كنت حاضراً.", "You are marked as away. Tell the organiser if you are here.")}</p>
              : started ? <Button onClick={() => setSigning(true)}><PenLine size={18} />{t("توقيع الحضور", "Sign attendance")}</Button>
                : <p className="text-muted">{t("يُفتح التوقيع يوم الاجتماع.", "Signing opens on the meeting day.")}</p>}
        </div>
      </div>
      <MyVotes meeting={m} />
      {signing && <SignatureDialog name={tv(me.name)} onClose={() => setSigning(false)} onSave={(v) => { signAttendance(m.id, me.id, v, nowTime()); setSigning(false); }} />}
    </Panel>
  );
}

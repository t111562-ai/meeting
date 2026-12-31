"use client";

import { Lock, MessageSquareReply, PenLine } from "lucide-react";
import { useState } from "react";
import { fmtStamp } from "@/lib/format";
import { useLang } from "@/lib/i18n";
import { approvalLabels, roleLabels } from "@/lib/labels";
import { approvalOf, approvers, minutesSigned } from "@/lib/meeting";
import { approveMinutes, askChanges, signMinutes, useData } from "@/lib/store";
import type { Meeting, Participant } from "@/lib/types";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Dialog } from "../ui/Dialog";
import { Field, Select, TextBox } from "../ui/Fields";
import { Panel } from "../ui/Panel";
import { SignatureDialog, SignatureMark, SignedVia } from "./Signature";
import { UnsignButton } from "./Unsign";

const isHolder = (p: Participant): p is Participant & { role: "chair" | "secretary" } => p.role === "chair" || p.role === "secretary";

/** The signed-in person's own answer: approve and sign, or send the minutes back with a note. */
export function MyApproval({ meeting: m }: { meeting: Meeting }) {
  const { t, tv, lang } = useLang();
  const meId = useData()?.me.personId;
  const [open, setOpen] = useState<"sign" | "changes" | null>(null);
  const [topicId, setTopicId] = useState("");
  const [words, setWords] = useState("");
  const me = approvers(m).find((p) => p.id === meId);
  if (!me || !m.reviewAt || m.archivedAt) return null;
  const mine = approvalOf(m, me);
  const name = tv(me.name);
  const sign = (drawing: string) => { if (isHolder(me)) signMinutes(m.id, me.role, drawing); else approveMinutes(m.id, drawing); setOpen(null); };
  if (mine.state === "approved") {
    return (
      <Panel className="no-print" title={t("وقّعت على هذا المحضر", "You signed these minutes")} note={mine.at ? fmtStamp(mine.at, lang) : undefined}>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <SignatureMark value={mine.signature} name={name} />
          <p className="flex items-center gap-2 text-sm text-muted"><Lock size={16} aria-hidden className="shrink-0" />{t("توقيعك محفوظ، ولا يُحذف إلا بموافقة مسؤول الموقع.", "Your signature is locked. It is removed only if a site admin agrees.")}</p>
        </div>
      </Panel>
    );
  }
  return (
    <Panel className="no-print ring-2 ring-gold" title={t("المحضر ينتظر ردك", "The minutes are waiting for your answer")} note={mine.state === "changes" ? t("وصل طلبك بالتعديل. يمكنك التوقيع إذا اكتفيت بالرد.", "Your request for changes was sent. You can still sign if the answer satisfies you.") : t("اقرأ المحضر، ثم اعتمده بتوقيعك أو اطلب تعديله.", "Read the minutes, then approve them with your signature or ask for changes.")}>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => setOpen("sign")}><PenLine size={18} aria-hidden />{t("اعتماد وتوقيع", "Approve and sign")}</Button>
        <Button variant="outline" onClick={() => setOpen("changes")}><MessageSquareReply size={18} aria-hidden />{t("طلب تعديل", "Ask for changes")}</Button>
      </div>
      {open === "sign" && <SignatureDialog name={name} lockNote onClose={() => setOpen(null)} onSave={sign} />}
      {open === "changes" && (
        <Dialog title={t("طلب تعديل المحضر", "Ask for changes to the minutes")} onClose={() => setOpen(null)}>
          <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); askChanges(m.id, topicId, words.trim(), name); setWords(""); setTopicId(""); setOpen(null); }}>
            {m.agenda.length > 0 && <Field label={t("عن أي موضوع؟", "About which topic?")}><Select value={topicId} onChange={setTopicId} options={[{ value: "", text: t("المحضر كله", "The minutes as a whole") }, ...m.agenda.map((a) => ({ value: a.id, text: tv(a.title) }))]} /></Field>}
            <Field label={t("ما المطلوب تعديله؟", "What should change?")}><TextBox rows={3} value={words} onChange={(v) => setWords(v.slice(0, 1000))} /></Field>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={!words.trim()}>{t("إرسال الطلب", "Send request")}</Button>
              <Button variant="outline" onClick={() => setOpen(null)}>{t("رجوع", "Go back")}</Button>
            </div>
          </form>
        </Dialog>
      )}
    </Panel>
  );
}

/** Who signed the minutes, when and how, and who has not answered yet. */
export function ApprovalList({ meeting: m }: { meeting: Meeting }) {
  const { t, tv, lang } = useLang();
  const meId = useData()?.me.personId;
  const [signing, setSigning] = useState<"chair" | "secretary" | null>(null);
  const list = approvers(m);
  const holder = m.participants.find((p) => p.role === signing);
  const count = list.filter((p) => approvalOf(m, p).state === "approved").length;
  return (
    <Panel className="no-print" title={t("اعتماد المحضر", "Approval of the minutes")} note={m.reviewAt ? t(`وقّع ${count} من ${list.length}. توقيع الرئيس والمقرر شرط للأرشفة.`, `${count} of ${list.length} signed. The chair and secretary must sign before archiving.`) : t("يبدأ التوقيع بعد إرسال المحضر للاعتماد.", "Signing starts once the minutes are sent for approval.")}>
      <ul className="divide-y divide-line">
        {list.map((p) => {
          const a = approvalOf(m, p);
          return (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0">
              <div className="min-w-0"><b className="break-words">{tv(p.name)}</b><span className="block text-sm text-muted">{t(roleLabels[p.role].ar, roleLabels[p.role].en)}</span></div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                {a.signature && <div><SignatureMark value={a.signature} name={tv(p.name)} className="h-10 w-24" /><SignedVia via={a.via} /></div>}
                {m.reviewAt && m.canManage && !a.signature && isHolder(p) && p.id !== meId && (p.hasAccount
                  ? <Button variant="quiet" onClick={() => signMinutes(m.id, p.role, "paper")}>{t("وقّع ورقياً", "Signed on paper")}</Button>
                  : <Button variant="outline" onClick={() => setSigning(p.role)}><PenLine size={18} aria-hidden />{t("توقيع على هذا الجهاز", "Sign on this device")}</Button>)}
                <div className="text-sm">
                  {m.canManage && !isHolder(p) && !p.hasAccount && !a.signature ? <span className="text-muted">{t("بدون حساب، ويكفي توقيع حضوره", "No account; the attendance signature is enough")}</span> : <Badge label={approvalLabels[a.state]} />}
                  {a.at && <span className="mt-0.5 block text-xs text-muted">{fmtStamp(a.at, lang)}</span>}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      {minutesSigned(m) && !m.archivedAt && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-ground p-3">
          <p className="flex min-w-0 items-start gap-2 text-sm"><Lock size={16} aria-hidden className="mt-1 shrink-0" />{t("المحضر مقفل لأنه موقّع. لا يُعدّل ولا يُحذف توقيع إلا بموافقة مسؤول الموقع.", "The minutes are signed and locked. Nothing changes and no signature goes unless a site admin agrees.")}</p>
          {(m.canManage || list.some((p) => p.id === meId && approvalOf(m, p).state === "approved")) && <UnsignButton meeting={m} />}
        </div>
      )}
      {signing && holder && <SignatureDialog name={tv(holder.name)} lockNote onClose={() => setSigning(null)} onSave={(v) => { signMinutes(m.id, signing, v); setSigning(null); }} onPaper={() => { signMinutes(m.id, signing, "paper"); setSigning(null); }} />}
    </Panel>
  );
}

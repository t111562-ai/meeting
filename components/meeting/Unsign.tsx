"use client";

import { Clock, LockOpen } from "lucide-react";
import { useState } from "react";
import { fmtStamp } from "@/lib/format";
import { useLang } from "@/lib/i18n";
import { answerUnsign, askUnsign, useData } from "@/lib/store";
import type { Meeting, UnsignRequest } from "@/lib/types";
import { Button } from "../ui/Button";
import { Confirm, Dialog } from "../ui/Dialog";
import { Field, TextBox } from "../ui/Fields";
import { Panel } from "../ui/Panel";

/** Saved signatures go only when an admin agrees: one person's attendance, or all those on the minutes. */
export function UnsignButton({ meeting: m, personId = "", className }: { meeting: Meeting; personId?: string; className?: string }) {
  const { t } = useLang();
  const data = useData();
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState("");
  const isAdmin = !!data?.me.isAdmin;
  if (data?.requests.some((r) => r.meetingId === m.id && r.personId === personId)) {
    return <p className="flex items-center gap-1.5 text-sm font-semibold text-saffron-ink"><Clock size={16} aria-hidden className="shrink-0" />{t("طلب الإزالة بانتظار مسؤول الموقع", "Removal is waiting for a site admin")}</p>;
  }
  const action = m.archivedAt
    ? isAdmin ? t("إعادة فتح للتصحيح", "Reopen to correct") : t("طلب إعادة الفتح", "Ask to reopen")
    : personId
      ? isAdmin ? t("إزالة التوقيع", "Remove signature") : t("طلب إزالة التوقيع", "Ask to remove it")
      : isAdmin ? t("إزالة التواقيع للتعديل", "Remove signatures to edit") : t("طلب إزالة التواقيع للتعديل", "Ask to remove signatures to edit");
  const effect = personId
    ? t("يُزال توقيع الحضور هذا فقط، ويمكن التوقيع من جديد.", "Only this attendance signature is removed. The person can sign again.")
    : t("تُزال كل تواقيع المحضر ويرجع مسودة. يُعدّل ثم يُرسل للاعتماد والتوقيع من جديد.", "Every signature on the minutes is removed and they become a draft. They are then corrected, sent and signed again.");
  const length = reason.trim().length;
  return (
    <>
      <Button variant="quiet" className={className} onClick={() => setAsking(true)}><LockOpen size={16} aria-hidden />{action}</Button>
      {asking && (
        <Dialog title={action} onClose={() => setAsking(false)}>
          <p className="mb-4 text-muted">{effect} {isAdmin ? t("يُحفظ السبب واسمك في السجل.", "The reason and your name are kept in the history.") : t("لا يتغير شيء حتى يوافق مسؤول الموقع.", "Nothing changes until a site admin agrees.")}</p>
          <form onSubmit={(e) => { e.preventDefault(); setAsking(false); void askUnsign(m.id, personId, reason.trim()); }}>
            <Field label={t("السبب", "Reason")}><TextBox rows={2} value={reason} onChange={(v) => setReason(v.slice(0, 500))} /></Field>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button type="submit" disabled={length < 3}>{isAdmin ? t("إزالة", "Remove") : t("إرسال الطلب", "Send request")}</Button>
              <Button variant="outline" onClick={() => setAsking(false)}>{t("رجوع", "Go back")}</Button>
            </div>
          </form>
        </Dialog>
      )}
    </>
  );
}

/** Requests waiting for the site admin. */
export function UnsignRequests({ requests }: { requests: UnsignRequest[] }) {
  const { t, tv, lang } = useLang();
  const [asking, setAsking] = useState<UnsignRequest | null>(null);
  if (!requests.length) return null;
  const what = (r: UnsignRequest) => (r.personId ? t(`إزالة توقيع حضور: ${tv(r.personName)}`, `Remove an attendance signature: ${tv(r.personName)}`) : t("إزالة تواقيع المحضر", "Remove the signatures on the minutes"));
  return (
    <Panel className="mb-6 ring-2 ring-gold" title={t("طلبات إزالة التواقيع", "Requests to remove signatures")} note={t("لا يُزال أي توقيع إلا بموافقتك.", "No signature is removed unless you agree.")}>
      <ul className="divide-y divide-line">
        {requests.map((r) => (
          <li key={r.id} className="grid gap-3 py-4 first:pt-0 last:pb-0 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
            <div className="min-w-0">
              <b className="break-words">{what(r)}</b>
              <p className="break-words text-sm text-muted">{tv(r.title) || t("اجتماع سري", "Private meeting")} <bdi>({r.ref})</bdi> · {t("مقدم الطلب", "Asked by")}: <bdi>{r.askedBy}</bdi> · {fmtStamp(r.at, lang)}</p>
              <p dir="auto" className="mt-1 whitespace-pre-line break-words">{r.reason}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => setAsking(r)}>{t("موافقة", "Agree")}</Button>
              <Button variant="outline" onClick={() => void answerUnsign(r, false)}>{t("رفض", "Refuse")}</Button>
            </div>
          </li>
        ))}
      </ul>
      {asking && (
        <Confirm
          title={what(asking)} action={t("موافقة وإزالة", "Agree and remove")} onClose={() => setAsking(null)}
          body={asking.personId ? t("يُحذف هذا التوقيع، ولا يرجع إلا بتوقيع جديد.", "This signature is deleted. Only signing again brings it back.") : t("تُحذف كل تواقيع هذا المحضر ويرجع مسودة. لا ترجع إلا بتوقيع جديد.", "Every signature on these minutes is deleted and they become a draft. Only signing again brings them back.")}
          onConfirm={() => { void answerUnsign(asking, true); setAsking(null); }}
        />
      )}
    </Panel>
  );
}

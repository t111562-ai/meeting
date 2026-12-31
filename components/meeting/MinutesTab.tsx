"use client";

import { Archive, Pencil, Plus, Send } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { addDays, today, uid } from "@/lib/format";
import { useLang } from "@/lib/i18n";
import { dateLabels, outcomeLabels, priorityLabels, proposalLabels } from "@/lib/labels";
import { closingGaps, draftGaps, minutesSigned, thread, unfinished } from "@/lib/meeting";
import { archiveMeeting, sendForApproval, updateMeeting } from "@/lib/store";
import type { Meeting } from "@/lib/types";
import { EditorRow } from "../forms/EditorRow";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Choice, Field, Input, Select, TextBox } from "../ui/Fields";
import { Empty, Panel } from "../ui/Panel";
import { ApprovalList, MyApproval } from "./Approval";
import { Comments } from "./Comments";
import { MinutesDocument } from "./RecordView";
import { VoteEditor } from "./Votes";

type ListKey = "agenda" | "recs" | "proposals" | "dates";

function MinutesEditor({ meeting: m, onSent }: { meeting: Meeting; onSent: () => void }) {
  const { t, tv } = useLang();
  const gaps = draftGaps(m);
  const people = [{ value: "", text: t("اختر شخصاً", "Choose a person") }, ...m.participants.map((p) => ({ value: p.id, text: tv(p.name) }))];

  const save = (change: (x: Meeting) => Partial<Meeting>) => updateMeeting(m.id, change);
  const patch = <K extends ListKey>(key: K, id: string, p: Partial<Meeting[K][number]>) =>
    save((x) => ({ [key]: x[key].map((r) => (r.id === id ? { ...r, ...p } : r)) }));
  const add = <K extends ListKey>(key: K, item: Meeting[K][number]) => save((x) => ({ [key]: [...x[key], item] }));
  const drop = (key: ListKey, id: string) => save((x) => ({ [key]: x[key].filter((r) => r.id !== id) }));
  const addButton = (text: string, onClick: () => void): ReactNode => <Button variant="outline" onClick={onClick}><Plus size={18} />{text}</Button>;
  const continued = m.agenda.filter(unfinished);

  return (
    <div className="grid grid-cols-1 gap-5">
      <p className="text-sm text-muted">{t("يُحفظ ما تكتبه تلقائياً. عند الانتهاء أرسل المحضر للاعتماد من آخر الصفحة. بعد أول توقيع يُقفل.", "Your writing is saved as you go. When you finish, send the minutes for approval at the end of this page. The first signature locks them.")}</p>

      <Panel title={t("الموضوعات التي نوقشت", "Topics discussed")} note={t("اختر نتيجة كل موضوع. ما يُستكمل يظهر تلقائياً في الاجتماع القادم.", "Set an outcome for each topic. Unfinished topics are offered to the next meeting.")} action={addButton(t("موضوع طارئ", "Extra topic"), () => add("agenda", { id: uid(), title: "", minutes: 10, presenterId: "", discussion: "", outcome: null }))}>
        {!m.agenda.length && <Empty>{t("لا توجد محاور. أضف ما نوقش في الاجتماع.", "There is no agenda. Add what was discussed.")}</Empty>}
        <ol className="grid gap-3">
          {m.agenda.map((a, i) => (
            <li key={a.id} className="flex rounded-xl border border-line">
              <span aria-hidden className={`ms-3 mt-6 size-3 shrink-0 rounded-full ${thread(i)}`} />
              <div className="grid min-w-0 flex-1 gap-3 p-3 sm:p-4">
                <Field label={`${i + 1}. ${t("الموضوع", "Topic")}`}><TextBox className="font-semibold" value={a.title} onChange={(title) => patch("agenda", a.id, { title })} /></Field>
                <Field label={t("خلاصة النقاش", "Discussion summary")}><TextBox rows={2} value={a.discussion} onChange={(discussion) => patch("agenda", a.id, { discussion })} /></Field>
                <Choice name={t("نتيجة الموضوع", "Topic outcome")} value={a.outcome} labels={outcomeLabels} onChange={(outcome) => patch("agenda", a.id, { outcome })} />
              </div>
            </li>
          ))}
        </ol>
      </Panel>

      <Panel title={t("أهم التوصيات", "Recommendations")} note={t("لكل توصية مسؤول وموعد تنفيذ.", "Each one has an owner and a due date.")} action={addButton(t("إضافة توصية", "Add recommendation"), () => add("recs", { id: uid(), text: "", ownerId: "", due: addDays(today(), 14), priority: "normal", status: "open" }))}>
        {!m.recs.length && <Empty>{t("لم تُسجل توصيات بعد.", "No recommendations yet.")}</Empty>}
        <ul className="grid gap-3">
          {m.recs.map((r) => (
            <EditorRow key={r.id} marker={r.priority === "high" ? "bg-madder" : "bg-indigo"} onRemove={() => drop("recs", r.id)}>
              <Field label={t("التوصية", "Recommendation")}><TextBox rows={2} disabled={!!r.votes?.length} value={r.text} onChange={(text) => patch("recs", r.id, { text })} /></Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={t("المسؤول عن التنفيذ", "Owner")}><Select value={r.ownerId} onChange={(ownerId) => patch("recs", r.id, { ownerId })} options={people} /></Field>
                <Field label={t("موعد التنفيذ", "Due date")}><Input type="date" value={r.due} onChange={(e) => patch("recs", r.id, { due: e.target.value })} /></Field>
              </div>
              <Choice name={t("الأولوية", "Priority")} value={r.priority} labels={priorityLabels} onChange={(priority) => patch("recs", r.id, { priority })} />
              <VoteEditor meeting={m} item={r} onVoting={(voting) => patch("recs", r.id, { voting })} />
            </EditorRow>
          ))}
        </ul>
      </Panel>

      <Panel title={t("المقترحات", "Proposals")} action={addButton(t("إضافة مقترح", "Add proposal"), () => add("proposals", { id: uid(), text: "", byId: "", state: "study" }))}>
        {!m.proposals.length && <Empty>{t("لم تُسجل مقترحات بعد.", "No proposals yet.")}</Empty>}
        <ul className="grid gap-3">
          {m.proposals.map((p) => (
            <EditorRow key={p.id} marker={p.state === "accepted" ? "bg-palm" : p.state === "study" ? "bg-saffron" : "bg-stone"} onRemove={() => drop("proposals", p.id)}>
              <Field label={t("المقترح", "Proposal")}><TextBox rows={2} disabled={!!p.votes?.length} value={p.text} onChange={(text) => patch("proposals", p.id, { text })} /></Field>
              <Field label={t("مقدم المقترح", "Proposed by")}><Select value={p.byId} onChange={(byId) => patch("proposals", p.id, { byId })} options={people} /></Field>
              <VoteEditor meeting={m} item={p} onVoting={(voting) => patch("proposals", p.id, { voting })} />
              <Choice name={t("قرار الاجتماع", "Decision")} value={p.state} labels={proposalLabels} onChange={(state) => patch("proposals", p.id, { state })} />
            </EditorRow>
          ))}
        </ul>
      </Panel>

      <Panel title={t("التواريخ المقررة والمرتقبة", "Dates decided and to be decided")} action={addButton(t("إضافة تاريخ", "Add date"), () => add("dates", { id: uid(), title: "", state: "decided", date: "" }))}>
        {!m.dates.length && <Empty>{t("لم تُسجل تواريخ بعد.", "No dates yet.")}</Empty>}
        <ul className="grid gap-3">
          {m.dates.map((d) => (
            <EditorRow key={d.id} marker={d.state === "decided" ? "bg-palm" : "bg-saffron"} onRemove={() => drop("dates", d.id)}>
              <Field label={t("المناسبة", "What the date is for")}><TextBox value={d.title} onChange={(title) => patch("dates", d.id, { title })} /></Field>
              <Choice name={t("حالة التاريخ", "Date status")} value={d.state} labels={dateLabels} onChange={(state) => patch("dates", d.id, { state })} />
              <Field className="sm:max-w-64" label={d.state === "decided" ? t("التاريخ", "Date") : t("يُحسم قبل (اختياري)", "Decide by (optional)")}>
                <Input type="date" value={d.date} onChange={(e) => patch("dates", d.id, { date: e.target.value })} />
              </Field>
            </EditorRow>
          ))}
        </ul>
      </Panel>

      <Panel title={t("الاجتماع القادم وملاحظات", "Next meeting and notes")}>
        <div className="grid gap-4">
          <Field className="sm:max-w-64" label={t("موعد الاجتماع القادم (اختياري)", "Next meeting date (optional)")}><Input type="date" value={m.nextDate} onChange={(e) => { const nextDate = e.target.value; save(() => ({ nextDate })); }} /></Field>
          <div>
            <p className="text-sm font-semibold">{t("موضوعات تُستكمل في الاجتماع القادم", "Topics to continue next time")}</p>
            {continued.length ? <ul className="mt-1 list-inside list-disc">{continued.map((a) => <li key={a.id}>{tv(a.title)}</li>)}</ul> : <p className="text-muted">{t("لا يوجد. تظهر هنا الموضوعات التي تُستكمل لاحقاً أو لم تُناقش.", "None. Topics marked “Continue next time” or “Not discussed” are listed here.")}</p>}
          </div>
          <Field label={t("ملاحظات عامة", "General notes")}><TextBox rows={3} value={m.notes} onChange={(notes) => save(() => ({ notes }))} /></Field>
        </div>
      </Panel>

      <Comments meeting={m} />

      <Panel title={t("إرسال المحضر للاعتماد", "Send the minutes for approval")} note={t("يصل إشعار للرئيس والمقرر والأعضاء الحاضرين ليوقّعوا أو يطلبوا تعديلاً.", "The chair, the secretary and the members present are notified to sign or ask for changes.")}>
        <Gaps meeting={m} title={t("قبل الإرسال:", "Before sending:")} gaps={gaps} />
        <Button disabled={gaps.length > 0 || !!m.reviewAt} onClick={() => { sendForApproval(m.id); onSent(); }}><Send size={18} aria-hidden />{t("إرسال للاعتماد", "Send for approval")}</Button>
      </Panel>
    </div>
  );
}

function Gaps({ meeting: m, title, gaps }: { meeting: Meeting; title: string; gaps: ReturnType<typeof draftGaps> }) {
  const { t } = useLang();
  if (!gaps.length) return null;
  return (
    <div className="mb-4 rounded-xl bg-saffron-soft p-4 text-saffron-ink">
      <b>{title}</b>
      <ul className="mt-1 list-inside list-disc">
        {gaps.map((g) => <li key={g.en}>{g.tab === "attendance" ? <Link className="underline" href={`/meetings/${m.id}?tab=attendance`}>{t(g.ar, g.en)}</Link> : t(g.ar, g.en)}</li>)}
      </ul>
    </div>
  );
}

/** Minutes waiting for signatures are read, not written. Before the first signature they can go back to being a draft. */
function MinutesInReview({ meeting: m, onEdit }: { meeting: Meeting; onEdit: () => void }) {
  const { t } = useLang();
  const router = useRouter();
  const gaps = closingGaps(m);
  return (
    <div className="grid grid-cols-1 gap-5">
      <MyApproval meeting={m} />
      <ApprovalList meeting={m} />
      <Comments meeting={m} />
      <Panel title={t("الأرشفة", "Archive")}>
        <Gaps meeting={m} title={t("قبل الأرشفة:", "Before archiving:")} gaps={gaps} />
        <div className="flex flex-wrap items-center gap-3">
          <Button disabled={gaps.length > 0} onClick={() => { archiveMeeting(m.id); router.replace(`/meetings/${m.id}`); }}><Archive size={18} aria-hidden />{t("اعتماد وأرشفة", "Approve and archive")}</Button>
          {!gaps.length && <Badge label={{ ar: "جاهز للأرشفة", en: "Ready to archive", tone: "palm" }} />}
          {!minutesSigned(m) && <Button variant="outline" onClick={onEdit}><Pencil size={16} aria-hidden />{t("تعديل المحضر", "Edit the minutes")}</Button>}
        </div>
        {!minutesSigned(m) && <p className="mt-3 text-sm text-muted">{t("أي تعديل يرجع المحضر مسودة، ثم ترسله للاعتماد من جديد.", "Any edit makes the minutes a draft again. You then send them for approval once more.")}</p>}
      </Panel>
      <MinutesDocument meeting={m} />
    </div>
  );
}

/** Managers write a draft here, then follow its approval. */
export function MinutesTab({ meeting: m }: { meeting: Meeting }) {
  const [editing, setEditing] = useState(false);
  const review = minutesSigned(m) || (!!m.reviewAt && !editing);
  return review ? <MinutesInReview meeting={m} onEdit={() => setEditing(true)} /> : <MinutesEditor meeting={m} onSent={() => setEditing(false)} />;
}

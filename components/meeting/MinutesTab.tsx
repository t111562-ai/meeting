"use client";

import { Archive, PenLine, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { addDays, today, uid } from "@/lib/format";
import { useLang } from "@/lib/i18n";
import { dateLabels, outcomeLabels, priorityLabels, proposalLabels } from "@/lib/labels";
import { closingGaps, thread, unfinished } from "@/lib/meeting";
import { archiveMeeting, signMinutes, updateMeeting, useData } from "@/lib/store";
import type { Meeting } from "@/lib/types";
import { EditorRow } from "../forms/EditorRow";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Choice, Field, Input, Select, TextBox } from "../ui/Fields";
import { Empty, Panel } from "../ui/Panel";
import { Comments } from "./Comments";
import { VoteEditor } from "./Votes";
import { SignatureDialog, SignatureMark, SignedVia } from "./Signature";

type ListKey = "agenda" | "recs" | "proposals" | "dates";

export function MinutesTab({ meeting: m }: { meeting: Meeting }) {
  const { t, tv } = useLang();
  const router = useRouter();
  const [signing, setSigning] = useState<"chair" | "secretary" | null>(null);
  const meId = useData()?.me.personId;
  const gaps = closingGaps(m);
  const people = [{ value: "", text: t("اختر شخصاً", "Choose a person") }, ...m.participants.map((p) => ({ value: p.id, text: tv(p.name) }))];
  const holder = (role: "chair" | "secretary") => m.participants.find((p) => p.role === role);

  /** Signatures approve the text as signed, so the store clears them on every edit. */
  const save = (change: (x: Meeting) => Partial<Meeting>) => updateMeeting(m.id, change);
  const patch = <K extends ListKey>(key: K, id: string, p: Partial<Meeting[K][number]>) =>
    save((x) => ({ [key]: x[key].map((r) => (r.id === id ? { ...r, ...p } : r)) }));
  const add = <K extends ListKey>(key: K, item: Meeting[K][number]) => save((x) => ({ [key]: [...x[key], item] }));
  const drop = (key: ListKey, id: string) => save((x) => ({ [key]: x[key].filter((r) => r.id !== id) }));
  const addButton = (text: string, onClick: () => void): ReactNode => <Button variant="outline" onClick={onClick}><Plus size={18} />{text}</Button>;
  const continued = m.agenda.filter(unfinished);

  return (
    <div className="grid gap-5">
      <p className="text-sm text-muted">{t("يُحفظ ما تكتبه تلقائياً. أي تعديل بعد توقيع المحضر يلغي التوقيع.", "Your writing is saved as you go. Editing signed minutes clears the signatures.")}</p>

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

      <Panel title={t("الاعتماد والأرشفة", "Approve and archive")}>
        <div className="grid gap-3 sm:grid-cols-2">
          {(["chair", "secretary"] as const).map((role) => {
            const who = holder(role);
            const value = role === "chair" ? m.chairSignature : m.secretarySignature;
            const elsewhere = who?.hasAccount && who.id !== meId;
            return (
              <div key={role} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-ground p-4">
                <div><span className="text-sm text-muted">{role === "chair" ? t("رئيس الاجتماع", "Chair") : t("مقرر الاجتماع", "Secretary")}</span><b className="block">{who ? tv(who.name) : t("غير محدد", "Not set")}</b></div>
                {value ? <div><SignatureMark value={value} name={who ? tv(who.name) : ""} /><SignedVia via={role === "chair" ? m.chairSignedVia : m.secretarySignedVia} /></div>
                  : elsewhere ? <div><span className="block text-sm text-muted">{t("يوقّع من حسابه", "Signs from their account")}</span><Button variant="quiet" className="px-0" onClick={() => signMinutes(m.id, role, "paper")}>{t("وقّع ورقياً", "Signed on paper")}</Button></div>
                    : <Button variant="outline" disabled={!who} onClick={() => setSigning(role)}><PenLine size={18} />{t("توقيع المحضر", "Sign minutes")}</Button>}
              </div>
            );
          })}
        </div>
        {gaps.length > 0 && (
          <div className="mt-4 rounded-xl bg-saffron-soft p-4 text-saffron-ink">
            <b>{t("قبل الأرشفة:", "Before archiving:")}</b>
            <ul className="mt-1 list-inside list-disc">
              {gaps.map((g) => <li key={g.en}>{g.tab === "attendance" ? <Link className="underline" href={`/meetings/${m.id}?tab=attendance`}>{t(g.ar, g.en)}</Link> : t(g.ar, g.en)}</li>)}
            </ul>
          </div>
        )}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button disabled={gaps.length > 0} onClick={() => { archiveMeeting(m.id); router.replace(`/meetings/${m.id}`); }}>
            <Archive size={18} />{t("اعتماد وأرشفة", "Approve and archive")}
          </Button>
          {!gaps.length && <Badge label={{ ar: "جاهز للأرشفة", en: "Ready to archive", tone: "palm" }} />}
        </div>
      </Panel>

      {signing && (
        <SignatureDialog
          name={tv(holder(signing)?.name ?? "")} onClose={() => setSigning(null)}
          onSave={(v) => { signMinutes(m.id, signing, v); setSigning(null); }} onPaper={() => { signMinutes(m.id, signing, "paper"); setSigning(null); }}
        />
      )}
    </div>
  );
}

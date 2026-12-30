"use client";

import { Plus } from "lucide-react";
import { fmtDuration, uid } from "@/lib/format";
import { useLang } from "@/lib/i18n";
import { agendaMinutes, carry, isBlank, thread, type CarryItem } from "@/lib/meeting";
import type { AgendaItem, Meeting } from "@/lib/types";
import { Button } from "../ui/Button";
import { Field, Input, Select, TextBox } from "../ui/Fields";
import { Panel } from "../ui/Panel";
import { AgendaBar } from "../ui/AgendaBar";
import { EditorRow } from "./EditorRow";

export function AgendaEditor({ draft, onChange, waiting, showErrors }: {
  draft: Meeting; onChange: (agenda: AgendaItem[]) => void; waiting: CarryItem[]; showErrors: boolean;
}) {
  const { t, tv, lang } = useLang();
  const { agenda } = draft;
  const total = agendaMinutes(draft);
  const set = (id: string, patch: Partial<AgendaItem>) => onChange(agenda.map((a) => (a.id === id ? { ...a, ...patch } : a)));
  const people = [{ value: "", text: t("بدون متحدث", "No speaker") }, ...draft.participants.map((p) => ({ value: p.id, text: tv(p.name) }))];
  const offers = waiting.filter((w) => !agenda.some((a) => a.carriedFrom?.itemId === w.item.id));

  return (
    <Panel
      title={t("محاور الاجتماع", "Agenda")}
      note={t(`الوقت الموزع: ${fmtDuration(total, lang)} من ${fmtDuration(draft.duration, lang)}`, `Time planned: ${fmtDuration(total, lang)} of ${fmtDuration(draft.duration, lang)}`)}
    >
      <AgendaBar agenda={agenda} className="mb-4 h-2.5" />
      {total > draft.duration && (
        <p role="status" className="mb-4 rounded-xl bg-saffron-soft p-3 text-sm text-saffron-ink">
          {t("المحاور أطول من مدة الاجتماع. زد المدة أو قلل وقت أحد المحاور.", "The agenda is longer than the meeting. Extend the meeting or shorten a topic.")}
        </p>
      )}
      {offers.length > 0 && (
        <div className="mb-4 rounded-xl bg-indigo-soft p-4">
          <h3 className="font-semibold text-indigo">{t("موضوعات تنتظر الاستكمال من اجتماعات سابقة", "Topics waiting from earlier meetings")}</h3>
          <ul className="mt-2 grid gap-2">
            {offers.map((w) => (
              <li key={w.item.id} className="flex flex-wrap items-center justify-between gap-2">
                <span className="min-w-0"><b>{tv(w.item.title)}</b> <span className="text-sm text-muted">{tv(w.meeting.title)}</span></span>
                <Button variant="outline" onClick={() => onChange([...agenda, carry(w)])}>{t("أضف للمحاور", "Add to agenda")}</Button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <ul className="grid gap-3">
        {agenda.map((a, i) => (
          <EditorRow key={a.id} marker={thread(i)} onRemove={() => onChange(agenda.filter((x) => x.id !== a.id))}>
            <Field label={`${i + 1}. ${t("عنوان المحور", "Topic")}`} error={showErrors && isBlank(a.title) && t("اكتب عنوان المحور", "Enter the topic")}>
              <TextBox value={a.title} onChange={(title) => set(a.id, { title })} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-[1fr_9rem]">
              <Field label={t("المتحدث", "Speaker")}>
                <Select value={people.some((p) => p.value === a.presenterId) ? a.presenterId : ""} onChange={(presenterId) => set(a.id, { presenterId })} options={people} />
              </Field>
              <Field label={t("المدة (دقيقة)", "Length (min)")}>
                <Input type="number" min={1} max={600} value={a.minutes || ""} onChange={(e) => set(a.id, { minutes: Math.max(0, Math.round(Number(e.target.value))) })} />
              </Field>
            </div>
          </EditorRow>
        ))}
      </ul>
      <Button variant="outline" className="mt-3" onClick={() => onChange([...agenda, { id: uid(), title: "", minutes: 15, presenterId: "", discussion: "", outcome: null }])}>
        <Plus size={18} />{t("إضافة محور", "Add topic")}
      </Button>
    </Panel>
  );
}

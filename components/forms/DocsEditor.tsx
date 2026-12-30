"use client";

import { Plus } from "lucide-react";
import { uid } from "@/lib/format";
import { useLang } from "@/lib/i18n";
import { isBlank } from "@/lib/meeting";
import type { Doc, Meeting } from "@/lib/types";
import { Button } from "../ui/Button";
import { Field, Input, Select, TextBox } from "../ui/Fields";
import { Empty, Panel } from "../ui/Panel";
import { EditorRow } from "./EditorRow";

export function DocsEditor({ draft, onChange, showErrors }: { draft: Meeting; onChange: (docs: Doc[]) => void; showErrors: boolean }) {
  const { t, tv } = useLang();
  const { docs } = draft;
  const set = (id: string, patch: Partial<Doc>) => onChange(docs.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  const people = [{ value: "", text: t("غير محدد", "Not assigned") }, ...draft.participants.map((p) => ({ value: p.id, text: tv(p.name) }))];
  return (
    <Panel title={t("الأوراق والمستندات", "Papers and documents")} note={t("أضف المستندات المطلوبة إن وجدت. تُرفع الملفات من صفحة الاجتماع بعد الحفظ.", "Add any documents people need. Files are uploaded on the meeting page after saving.")}>
      {docs.length === 0 && <Empty>{t("لا توجد مستندات مطلوبة لهذا الاجتماع.", "No documents are needed for this meeting.")}</Empty>}
      <ul className="grid gap-3">
        {docs.map((d) => (
          <EditorRow key={d.id} marker={d.ready ? "bg-palm" : "bg-saffron"} onRemove={() => onChange(docs.filter((x) => x.id !== d.id))}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t("اسم المستند", "Document name")} error={showErrors && isBlank(d.title) && t("اكتب اسم المستند", "Enter the document name")}>
                <TextBox value={d.title} onChange={(title) => set(d.id, { title })} />
              </Field>
              <Field label={t("المسؤول عن تجهيزه", "Prepared by")}>
                <Select value={people.some((p) => p.value === d.ownerId) ? d.ownerId : ""} onChange={(ownerId) => set(d.id, { ownerId })} options={people} />
              </Field>
              <Field label={t("رابط المستند (اختياري)", "Document link (optional)")} error={showErrors && !!d.link && !/^https?:\/\//i.test(d.link) && t("يبدأ الرابط بـ https://", "Start the link with https://")}>
                <Input type="url" dir="ltr" value={d.link} onChange={(e) => set(d.id, { link: e.target.value })} />
              </Field>
              <label className="flex min-h-11 items-center gap-2 self-end font-semibold">
                <input type="checkbox" className="size-5 accent-brand" checked={d.required} onChange={(e) => set(d.id, { required: e.target.checked })} />
                {t("مستند إلزامي", "Required document")}
              </label>
            </div>
          </EditorRow>
        ))}
      </ul>
      <Button variant="outline" className="mt-3" onClick={() => onChange([...docs, { id: uid(), title: "", ownerId: "", required: true, ready: false, link: "" }])}>
        <Plus size={18} />{t("إضافة مستند", "Add document")}
      </Button>
    </Panel>
  );
}

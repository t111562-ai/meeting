"use client";

import { Download, Trash2, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { attachFile, fileLink, startUpload, type Problem } from "@/app/actions";
import { useLang } from "@/lib/i18n";
import { problemText } from "@/lib/problems";
import { reload, saveNow } from "@/lib/store";
import type { Doc } from "@/lib/types";
import { Button, IconButton } from "../ui/Button";
import { Confirm } from "../ui/Dialog";

const MAX = 20 * 1024 * 1024;
const accept = ".pdf,.png,.jpg,.jpeg,.docx,.xlsx,.pptx";
const kinds: Record<string, string> = {
  pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

/** The file of one document: open it, and for its preparer add, replace or remove it. */
export function DocFile({ meetingId, doc, canEdit }: { meetingId: string; doc: Doc; canEdit: boolean }) {
  const { t, tv } = useLang();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState("");
  const say = (p: Problem) => setNote(t(problemText[p].ar, problemText[p].en));
  const work = async (job: () => Promise<Problem | null>) => {
    setBusy(true);
    setNote("");
    const problem = await job().catch((): Problem => "failed");
    if (problem) say(problem);
    setBusy(false);
  };

  const upload = (file?: File) => {
    if (!file) return;
    const type = kinds[file.name.split(".").pop()?.toLowerCase() ?? ""];
    if (!type) return setNote(t("الأنواع المقبولة: PDF وWord وExcel وPowerPoint وصور PNG وJPG.", "Accepted types: PDF, Word, Excel, PowerPoint, PNG and JPG."));
    if (!file.size || file.size > MAX) return setNote(t("اختر ملفاً غير فارغ وحجمه 20 ميغابايت أو أقل.", "Choose a file that is not empty and is 20 MB or smaller."));
    void work(async () => {
      await saveNow();
      const start = await startUpload(meetingId, doc.id, file.name);
      if (!start.ok) return start.problem;
      const sent = await fetch(start.value.url, { method: "PUT", headers: { "content-type": type }, body: new Blob([file], { type }) });
      if (!sent.ok) return "failed";
      const done = await attachFile(doc.id, start.value.path, file.name, file.size);
      await reload();
      return done.ok ? null : done.problem;
    });
  };
  const open = () => work(async () => {
    const r = await fileLink(doc.id);
    if (!r.ok) return r.problem;
    window.location.assign(r.value);
    return null;
  });
  const remove = () => {
    setAsking(false);
    void work(async () => {
      const r = await attachFile(doc.id, null, null, null);
      await reload();
      return r.ok ? null : r.problem;
    });
  };
  const size = doc.file ? (doc.file.size >= 1048576 ? `${(doc.file.size / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(doc.file.size / 1024))} KB`) : "";

  if (!doc.file && !canEdit) return null;
  return (
    <div className="ms-8 mt-1">
      <div className="flex flex-wrap items-center gap-1">
        {doc.file && <Button variant="outline" className="min-w-0 max-w-full" disabled={busy} onClick={() => void open()}><Download size={16} className="shrink-0" /><span className="truncate" dir="auto">{doc.file.name}</span><bdi dir="ltr" className="shrink-0 text-xs text-muted">{size}</bdi></Button>}
        {canEdit && <Button variant="quiet" disabled={busy} onClick={() => input.current?.click()}><Upload size={16} />{busy ? t("لحظة…", "One moment…") : doc.file ? t("استبدال", "Replace") : t("رفع ملف", "Upload file")}</Button>}
        {canEdit && doc.file && <IconButton label={t(`حذف ملف ${tv(doc.title)}`, `Remove the file of ${tv(doc.title)}`)} disabled={busy} onClick={() => setAsking(true)}><Trash2 size={16} /></IconButton>}
        <input ref={input} type="file" accept={accept} hidden aria-label={t(`ملف ${tv(doc.title)}`, `File for ${tv(doc.title)}`)} onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ""; }} />
      </div>
      {note && <p role="alert" className="mt-1 text-sm text-madder">{note}</p>}
      {asking && <Confirm title={t("حذف الملف؟", "Remove this file?")} body={t("يُحذف الملف نهائياً، ويبقى اسم المستند في القائمة.", "The file is deleted for good. The document stays on the list.")} action={t("حذف الملف", "Remove file")} onClose={() => setAsking(false)} onConfirm={remove} />}
    </div>
  );
}

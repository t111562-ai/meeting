"use client";

import { Download, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { today } from "@/lib/format";
import { useLang } from "@/lib/i18n";
import { download } from "@/lib/message";
import { importData, isData } from "@/lib/import";
import type { Content, Data } from "@/lib/types";
import { Button } from "../ui/Button";
import { Confirm } from "../ui/Dialog";
import { Panel } from "../ui/Panel";

export function Backup({ data }: { data: Data }) {
  const { t, lang } = useLang();
  const file = useRef<HTMLInputElement>(null);
  const [incoming, setIncoming] = useState<Content | null>(null);
  const [note, setNote] = useState("");
  const open = async (f?: File) => {
    if (!f) return;
    try {
      const parsed: unknown = JSON.parse(await f.text());
      if (!isData(parsed)) throw new Error("shape");
      setNote("");
      setIncoming(parsed);
    } catch {
      setNote(t("هذا الملف ليس نسخة احتياطية من محضر.", "This file is not a Mahdar backup."));
    }
  };
  return (
    <Panel className="mt-8" title={t("نسخة احتياطية", "Backup")} note={t("تُحفظ الاجتماعات في قاعدة البيانات. نزّل نسخة إضافية كل أسبوع واحفظها في مكان آمن. لا تشمل الملفات المرفوعة ولا الاجتماعات السرية التي لا تراها.", "Meetings are kept in the database. Download an extra copy every week and keep it somewhere safe. It leaves out uploaded files and private meetings you cannot see.")}>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => download(`mahdar-${today()}.json`, JSON.stringify({ people: data.people, meetings: data.meetings }), "application/json")}><Download size={18} />{t("تنزيل نسخة", "Download copy")}</Button>
        {data.me.isAdmin && <Button variant="outline" onClick={() => file.current?.click()}><Upload size={18} />{t("استرجاع نسخة", "Restore copy")}</Button>}
        <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => { void open(e.target.files?.[0]); e.target.value = ""; }} />
      </div>
      {note && <p role="alert" className="mt-3 text-madder">{note}</p>}
      {incoming && (
        <Confirm
          title={t("استرجاع هذه النسخة؟", "Restore this copy?")} action={t("إضافة الاجتماعات", "Add meetings")} onClose={() => setIncoming(null)}
          body={t(`في الملف ${incoming.meetings.length} من سجلات الاجتماعات. تُضاف لقاعدة البيانات، ويُستبدل الاجتماع الموجود بنسخة الملف.`, `The file has ${incoming.meetings.length} meetings. They are added to the database, and any that already exist are replaced by the file's version.`)}
          onConfirm={() => { void importData(incoming, data, lang); setIncoming(null); }}
        />
      )}
    </Panel>
  );
}

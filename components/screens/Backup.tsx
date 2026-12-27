"use client";

import { Download, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { today } from "@/lib/format";
import { useLang } from "@/lib/i18n";
import { download } from "@/lib/message";
import { isData, replaceData } from "@/lib/store";
import type { Data } from "@/lib/types";
import { Button } from "../ui/Button";
import { Confirm } from "../ui/Dialog";
import { Panel } from "../ui/Panel";

export function Backup({ data }: { data: Data }) {
  const { t } = useLang();
  const file = useRef<HTMLInputElement>(null);
  const [incoming, setIncoming] = useState<Data | null>(null);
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
    <Panel className="mt-8" title={t("نسخة احتياطية", "Backup")} note={t("تُحفظ الاجتماعات في متصفح هذا الجهاز فقط. نزّل نسخة للاحتفاظ بها أو نقلها.", "Meetings are kept only in this device's browser. Download a copy to keep or move them.")}>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => download(`mahdar-${today()}.json`, JSON.stringify(data), "application/json")}><Download size={18} />{t("تنزيل نسخة", "Download copy")}</Button>
        <Button variant="outline" onClick={() => file.current?.click()}><Upload size={18} />{t("استرجاع نسخة", "Restore copy")}</Button>
        <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => { void open(e.target.files?.[0]); e.target.value = ""; }} />
      </div>
      {note && <p role="alert" className="mt-3 text-madder">{note}</p>}
      {incoming && (
        <Confirm
          title={t("استرجاع هذه النسخة؟", "Restore this copy?")} action={t("استبدال البيانات", "Replace data")} onClose={() => setIncoming(null)}
          body={t(`ستحل ${incoming.meetings.length} من سجلات الاجتماعات محل البيانات الحالية (${data.meetings.length}).`, `The ${incoming.meetings.length} meetings in the file will replace the ${data.meetings.length} here now.`)}
          onConfirm={() => { replaceData(incoming); setIncoming(null); }}
        />
      )}
    </Panel>
  );
}

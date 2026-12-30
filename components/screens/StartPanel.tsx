"use client";

import { useState } from "react";
import { browserMeetings, importData } from "@/lib/import";
import { useLang } from "@/lib/i18n";
import { seed } from "@/lib/seed";
import type { Content, Data } from "@/lib/types";
import { Button } from "../ui/Button";
import { Panel } from "../ui/Panel";

/** Shown while the database is empty: brings in this browser's meetings, or the made-up samples. */
export function StartPanel({ data }: { data: Data }) {
  const { t, lang } = useLang();
  const [mine] = useState(browserMeetings);
  const [busy, setBusy] = useState(false);
  const bring = async (source: Content) => {
    setBusy(true);
    await importData(source, data, lang);
    setBusy(false);
  };
  return (
    <Panel
      className="mb-6" title={t("قاعدة البيانات فارغة", "The database is empty")}
      note={mine
        ? t(`يوجد في هذا المتصفح ${mine.meetings.length} من سجلات الاجتماعات. انقلها لقاعدة البيانات، وستبقى نسختها هنا.`, `This browser holds ${mine.meetings.length} meetings. Move them to the database; the copy here stays.`)
        : t("أنشئ أول اجتماع، أو أضف اجتماعات تجريبية بأسماء وهمية.", "Create your first meeting, or add sample meetings with made-up names.")}
    >
      <div className="flex flex-wrap gap-2">
        {mine && <Button disabled={busy} onClick={() => bring(mine)}>{t("نقل اجتماعات المتصفح", "Move this browser's meetings")}</Button>}
        {!mine && <Button variant="outline" disabled={busy} onClick={() => bring(seed())}>{t("إضافة بيانات تجريبية", "Add sample data")}</Button>}
      </div>
    </Panel>
  );
}

"use client";

import { History } from "lucide-react";
import { useState } from "react";
import { loadHistory, type Result } from "@/app/actions";
import { fmtStamp } from "@/lib/format";
import { useLang } from "@/lib/i18n";
import { actionLabels, ballotLabels, commentLabels, recStatusLabels, rsvpLabels, sectionLabels, viaLabels, type Label } from "@/lib/labels";
import { problemText } from "@/lib/problems";
import type { HistoryEntry } from "@/lib/types";
import { Button } from "../ui/Button";
import { Panel } from "../ui/Panel";

const words: Record<string, Label> = { ...rsvpLabels, ...recStatusLabels, ...viaLabels, ...ballotLabels, accepted: commentLabels.accepted, declined: commentLabels.declined };

/** Who changed what, and when. Without a meeting it shows the whole site. */
export function HistoryPanel({ meetingId, className }: { meetingId: string | null; className?: string }) {
  const { t, lang } = useLang();
  const [found, setFound] = useState<Result<HistoryEntry[]> | null>(null);
  const [busy, setBusy] = useState(false);
  const load = async () => {
    setBusy(true);
    setFound(await loadHistory(meetingId).catch(() => ({ ok: false as const, problem: "failed" as const })));
    setBusy(false);
  };
  /** The database ends some details with a code, such as "name: yes". */
  const detail = (text: string) => text.replace(/: (\w+)$/, (all, code: string) => (words[code] ? `: ${t(words[code].ar, words[code].en)}` : all));
  return (
    <Panel
      className={className} title={t("سجل التعديلات", "Change history")} note={t("من عدّل، وماذا، ومتى.", "Who changed what, and when.")}
      action={<Button variant="outline" disabled={busy} onClick={() => void load()}><History size={18} />{found ? t("تحديث", "Refresh") : t("عرض السجل", "Show history")}</Button>}
    >
      {!found && <p className="text-muted">{t("يُسجل كل تعديل تلقائياً، ولا يمكن حذفه من الموقع.", "Every change is recorded and cannot be removed from the site.")}</p>}
      {found && !found.ok && <p role="alert" className="text-madder">{t(problemText[found.problem].ar, problemText[found.problem].en)}</p>}
      {found?.ok && (found.value.length ? (
        <ol className="divide-y divide-line">
          {found.value.map((h) => (
            <li key={h.id} className="grid gap-0.5 py-3 first:pt-0 last:pb-0">
              <p className="break-words"><b>{h.actor_name}</b> · {t(actionLabels[h.action].ar, actionLabels[h.action].en)}{h.sections.length > 0 && `: ${h.sections.map((s) => (sectionLabels[s] ? t(sectionLabels[s].ar, sectionLabels[s].en) : s)).join(t("، ", ", "))}`}</p>
              {h.detail && <p dir="auto" className="break-words text-sm">{detail(h.detail)}</p>}
              <p className="text-sm text-muted">{fmtStamp(h.at, lang)}{!meetingId && <> · <bdi>{h.meeting_ref}</bdi></>}</p>
            </li>
          ))}
        </ol>
      ) : <p className="text-muted">{t("لا توجد تعديلات بعد التحديث الأخير.", "No changes since the history began.")}</p>)}
    </Panel>
  );
}
